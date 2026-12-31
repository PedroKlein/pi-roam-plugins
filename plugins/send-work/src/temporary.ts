// Everyone's place for sessions that delete themselves, and in it, while it is needed, the session whose model finds the
// place for a piece of work.
import {
	BACKGROUND_CONTEXT,
	type Context,
	type FacetHost,
	method,
	obj,
	opt,
	PersonId,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	query,
	reportError,
	SessionId,
	sessionOf,
	str,
	Workspace,
	WorkspaceId,
	withAbortSignal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { Finder, FindsWith, KeptFor, Temporary } from "../contract.ts";
import { sendWorkPlugin } from "../plugin.ts";
import { asPerson, preferenceOf } from "./people.ts";
import { removeSession, startSession } from "./session.ts";

/** Between two texts a person writes, so that the second needn't wait for a session to start. */
const FINDER_IDLE_MS = 60_000;
const ASK_MS = 30_000;
const PEOPLE_MAX = 1000;

const Homes = sendWorkPlugin.table("homes", {
	version: 1,
	columns: { person: PersonId, workspace: WorkspaceId, finder: opt(SessionId) },
	key: ["person"],
});

export const TemporaryStore = sendWorkPlugin.local("temporary-store", {
	version: 1,
	params: {},
	members: {
		/** The person's place, made the first time. */
		home: method(obj({ person: PersonId }), obj({ workspace: WorkspaceId, finder: opt(SessionId) })),
		/** Asks the model that finds places. */
		ask: method(obj({ person: PersonId, system: str(), text: str() }), obj({ answer: str(), error: str() })),
		/** Deletes the sessions nobody wrote in for as long as their owner keeps them. */
		sweep: method(),
	},
});

interface FinderHere {
	readonly session: Promise<SessionId>;
	readonly model: string;
	timer: NodeJS.Timeout | undefined;
}

export function serveTemporary(host: FacetHost<PiRoamPrincipal>): void {
	workspaceServer(host, Temporary, { making: async () => Promise.resolve({ private: true }) });

	host.serve(TemporaryStore, (_params, self) => {
		const homes = self.table(Homes);
		const runtime = self.registry(ServerRuntime);
		const making = new Map<PersonId, Promise<WorkspaceId>>();
		const finders = new Map<PersonId, FinderHere>();

		const rowOf = async (person: PersonId, ctx: Context) => self.tx(async (tx) => tx.get(homes, { person }), ctx);

		const homeOf = async (person: PersonId, ctx: Context): Promise<WorkspaceId> => {
			const row = await rowOf(person, ctx);

			if (row !== undefined && (await isThere(row.workspace, ctx))) {
				return row.workspace;
			}

			const workspace = await asPerson(
				runtime.value.host,
				person,
				async (as) => {
					const make = withTicks(await as.get(Workspace, { workspace: PI_WORKSPACE }), "make");

					if (make === undefined) {
						throw new Error("Only people who may make places in this Pi can have temporary sessions.");
					}

					const made = await make.makeWorkspace({ kind: Temporary.name, name: "Temporary", input: {} }, as);

					return made.workspace;
				},
				ctx,
			);

			await self.tx(async (tx) => {
				tx.put(homes, { person, workspace });

				return Promise.resolve();
			}, ctx);

			return workspace;
		};

		const isThere = async (workspace: WorkspaceId, ctx: Context): Promise<boolean> =>
			runtime.value.host.root(async (root) => {
				try {
					return (await root.get(Workspace, { workspace })).info.value.present;
				} catch {
					return false;
				}
			}, ctx);

		/** One at a time for a person, or two first sends would make two places. */
		const home = async (person: PersonId, ctx: Context): Promise<WorkspaceId> => {
			const next = making.get(person) ?? homeOf(person, ctx).finally(() => making.delete(person));
			making.set(person, next);

			return next;
		};

		const setFinder = async (person: PersonId, finder: SessionId | undefined, ctx: Context) =>
			self.tx(async (tx) => {
				tx.update(homes, { person }, { finder });

				return Promise.resolve();
			}, ctx);

		const dropFinder = async (person: PersonId, session: SessionId, ctx: Context): Promise<void> => {
			await removeSession(person, session, runtime.value.host, ctx).catch((error: unknown) => {
				reportError("send-work: removing the session that finds places", error, ctx);
			});

			await setFinder(person, undefined, ctx);
		};

		const finderOf = async (person: PersonId, ctx: Context): Promise<FinderHere> => {
			const model = await preferenceOf(runtime.value.host, person, FindsWith, ctx);
			const key = JSON.stringify(model);
			const here = finders.get(person);

			if (here?.model === key) {
				return here;
			}

			const start = async () => {
				// Pi Roam never removes the scratch folder it would make for the session, so it gets one that is there.
				const folder = runtime.value.cacheDir;
				const spot = { workspace: await home(person, ctx), folder, name: "Finding the place" };
				const old = (await rowOf(person, ctx))?.finder;

				if (old !== undefined) {
					await dropFinder(person, old, ctx);
				}

				const session = await startSession(
					person,
					{ ...spot, ...(model === null ? {} : { model }) },
					runtime.value.host,
					ctx,
				);

				await setFinder(person, session, ctx);

				return session;
			};

			const next: FinderHere = { model: key, session: start(), timer: undefined };
			finders.set(person, next);

			return next;
		};

		const letGo = (person: PersonId, finder: FinderHere) => {
			clearTimeout(finder.timer);

			finder.timer = setTimeout(() => {
				if (finders.get(person) === finder) {
					finders.delete(person);

					finder.session
						.then(async (session) => dropFinder(person, session, BACKGROUND_CONTEXT))
						.catch((error: unknown) => {
							reportError("send-work: letting go of the session that finds places", error, BACKGROUND_CONTEXT);
						});
				}
			}, FINDER_IDLE_MS).unref();
		};

		const ask = async (person: PersonId, asked: { system: string; text: string }, ctx: Context) => {
			const finder = await finderOf(person, ctx);
			clearTimeout(finder.timer);

			try {
				const session = await finder.session;

				return await runtime.value.host.root(
					async (root) => (await root.get(Finder, { session })).ask(asked, root),
					withAbortSignal(AbortSignal.timeout(ASK_MS), ctx),
				);
			} catch (error) {
				finders.delete(person);
				reportError("send-work: asking where work belongs", error, ctx);

				return { answer: "", error: "The model that finds the place didn't answer." };
			} finally {
				letGo(person, finder);
			}
		};

		const sweep = async (ctx: Context): Promise<void> => {
			const { items } = await self.tx(async (tx) => tx.page(homes, query(Homes), PEOPLE_MAX), ctx);

			for (const { person, workspace, finder } of items) {
				if (!(await isThere(workspace, ctx))) {
					continue;
				}

				const kept = await preferenceOf(runtime.value.host, person, KeptFor, ctx);

				const sessions = await runtime.value.host.root(async (root) => {
					const place = withTicks(await root.get(Workspace, { workspace }), "present");
					const watch = await place?.children.watch(root);
					await watch?.stop();

					return watch?.value.rows ?? [];
				}, ctx);

				const isLeftOver = finder !== undefined && !finders.has(person);

				for (const { workspace: session, presence } of sessions) {
					const isOver =
						presence.kind === "present" &&
						presence.attention !== "working" &&
						presence.touchedAt + kept < Date.now();

					if (session === finder ? isLeftOver : isOver) {
						await removeSession(person, sessionOf(session), runtime.value.host, ctx);
					}
				}
			}
		};

		return {
			home: async ({ person }, ctx) => {
				const workspace = await home(person, ctx);
				const finder = (await rowOf(person, ctx))?.finder;

				return { workspace, ...(finder === undefined ? {} : { finder }) };
			},
			ask: async ({ person, ...asked }, ctx) => ask(person, asked, ctx),
			sweep: async (ctx) => {
				await sweep(ctx);

				return null;
			},
		};
	});
}
