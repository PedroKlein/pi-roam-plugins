// What the server keeps of each session's box, and the one place that starts, stops and empties them.
import { basename } from "node:path";
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Ctx,
	type FacetHost,
	int,
	invalid,
	keyed,
	method,
	obj,
	type PiRoamPrincipal,
	reportError,
	SessionId,
	type Static,
	str,
	untilAborted,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { ContainerParts } from "../contract.server.ts";
import { FIRST_MAKING, Making, PartNow, Seen } from "../contract.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { bringBack, bringIn, keepSafe, look, type Source, sourceOf } from "./code.ts";
import * as docker from "./docker.ts";
import type { RunnerHub } from "./hub.ts";
import { updatingParts } from "./parts.ts";
import { turnsOfSessions } from "./turns.ts";

const MINUTE = 60_000;
/** How long the files of a removed session stay. */
const KEPT_MS = 7 * 24 * 60 * MINUTE;

const Kept = obj({
	/** The sandbox it was made from. */
	name: str(),
	making: Making,
	/** The folder of This device that was picked; empty for an empty box. */
	source: str(),
	/** Where its code is, inside it. */
	tree: str(),
	/** Its files are all there. */
	filled: bool(),
	/** Why it couldn't start the last time; empty when it could. */
	problem: str(),
	branch: str(),
	/** When Roam removed its session; 0 before. */
	removedAt: int(),
});

/** What is kept of a box. */
export type Kept = Static<typeof Kept>;

const KeptBoxes = sandboxesPlugin.document("boxes", {
	schema: Kept,
	version: 2,
	migrate: (old) => {
		const first = old as Kept;

		return { ...first, making: { ...FIRST_MAKING, ...first.making } };
	},
	keyed: true,
	persist: true,
	initial: () => ({
		name: "",
		making: FIRST_MAKING,
		source: "",
		tree: "",
		filled: false,
		problem: "",
		branch: "",
		removedAt: 0,
	}),
	checkpointWhen: () => true,
});

const KeptSessions = sandboxesPlugin.document("sessions", {
	schema: obj({ all: arr(str()) }),
	version: 1,
	persist: true,
	initial: () => ({ all: [] }),
	checkpointWhen: () => true,
});

const At = obj({ session: SessionId });

/** For the plugin's own server code: it checks no caller. */
export const Boxes = sandboxesPlugin.local("boxes", {
	version: 1,
	params: {},
	members: {
		kept: keyed(Kept),
		/** The sessions whose boxes run. */
		running: arr(str()),
		/** The boxes there are, by runner. */
		counts: arr(obj({ runner: str(), sandboxes: int() })),
		/** What other plugins add to the boxes that run. */
		parts: arr(obj({ session: str(), all: arr(PartNow) })),
		/**
		 * Keeps what a session's box is made from, and answers the folder to work in. Nothing is made yet: that can take
		 * minutes and fail, and only a session that runs already can say so. Can come again for the same one.
		 */
		make: method(obj({ session: SessionId, name: str(), making: Making, source: str() }), str()),
		/** Starts it unless it runs; the first time it makes the container and copies the code. Whether this was that time. */
		ready: method(At, bool()),
		/** Calls every part for a box that runs, now. */
		updateParts: method(At),
		look: method(At, Seen),
		bringBack: method(At, str()),
		/** Its container goes now, its files in a week. */
		removed: method(At),
		/** Stops what nobody has used for its time, and deletes the files whose time is over, as of `at`. */
		tend: method(obj({ at: int() })),
	},
});

/** Serves them. */
export function serveBoxes(host: FacetHost<PiRoamPrincipal>, hub: RunnerHub): void {
	host.serve(Boxes, (_params, self) => {
		const kept = self.document(KeptBoxes);
		const sessions = self.document(KeptSessions);
		const things = self.get(Things, {});
		const running = self.writable<string[]>([]);
		const usedAt = new Map<string, number>();
		const turns = turnsOfSessions();
		const inTurn = turns.take;
		/** Those whose new container isn't ready yet. */
		const starting = new Set<string>();
		const partsNow = self.writable<{ session: string; all: PartNow[] }[]>([]);
		const runtime = self.registry(ServerRuntime);
		const added = self.registry(ContainerParts);

		const parts = updatingParts({
			parts: () => added.value,
			asServer: async (step, context) => runtime.value.host.root(step, context),
			show: (session, all) => {
				const before = partsNow.value.find((one) => one.session === session)?.all ?? [];

				if (JSON.stringify(before) !== JSON.stringify(all)) {
					const others = partsNow.value.filter((one) => one.session !== session);
					partsNow.set(all.length === 0 ? others : [...others, { session, all: [...all] }]);
				}
			},
			report: (what, error) => {
				reportError(what, error, BACKGROUND_CONTEXT);
			},
		});

		const counts = self.writable<{ runner: string; sandboxes: number }[]>([]);

		const nameOf = async (session: string, box: Kept, ctx: Ctx<PiRoamPrincipal>): Promise<docker.Name> => ({
			engine: hub.engineOf(box.making.runner),
			pi: await things.pi({}, ctx),
			session,
		});

		const keep = async (session: string, part: Partial<Kept>, ctx: Ctx<PiRoamPrincipal>): Promise<unknown> =>
			kept.change(session, (draft) => void Object.assign(draft, part), ctx);

		const setRunning = (session: string, runs: boolean): void => {
			if (running.value.includes(session) !== runs) {
				running.set(runs ? [...running.value, session] : running.value.filter((other) => other !== session));
			}
		};

		const boxOf = async (session: string, ctx: Ctx<PiRoamPrincipal>) => {
			const box = await kept.get(session, ctx);

			if (box === undefined || box.name === "") {
				throw new Error("This session has no sandbox");
			}

			return { box, name: await nameOf(session, box, ctx) };
		};

		const started = async (
			session: string,
			name: docker.Name,
			box: Kept,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<void> => {
			usedAt.set(session, Date.now());
			const { making, source, filled } = box;

			if (source !== "" && !making.copies) {
				throw new Error(
					`${box.name} can't copy a folder of This device here: its settings don't let it, or not for people without access to This device`,
				);
			}

			const from = filled ? undefined : await checkout(box);

			// One that runs without its files is left from a start that Pi's own end cut off.
			if (!filled || !(await docker.isRunning(name))) {
				starting.add(session);

				try {
					await docker.start(name, making, parts.variables());

					if (from !== undefined) {
						await bringIn(name, making, from);
					}

					await parts.first(session, async (...script) => docker.shellIn(name, box.tree, ...script));
					await docker.begin(name, making, box.tree);
				} catch (error) {
					await docker.stop(name).catch(() => undefined);
					parts.forget(session);
					throw error;
				} finally {
					starting.delete(session);
				}
			}

			if (!filled || box.problem !== "") {
				await keep(session, { filled: true, problem: "" }, ctx);
			}

			setRunning(session, true);
		};

		const checkout = async ({ source, tree }: Pick<Kept, "source" | "tree">) => {
			const found = source === "" ? undefined : await sourceOf(source);

			if (source !== "" && found === undefined) {
				throw new Error(`${source} isn't in a Git repository`);
			}

			return found === undefined ? undefined : { ...found, tree };
		};

		const isWorking = async (session: string, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> => {
			const [facts] = await things.factsOf({ rows: [session as WorkspaceId] }, ctx);
			// A subagent can still work after the main conversation failed, which `attention` then says instead.
			const busy = (facts?.summary as { readonly busy?: number } | null | undefined)?.busy ?? 0;

			return facts?.attention === "working" || busy > 0;
		};

		const bring = async (
			session: string,
			name: docker.Name,
			box: Kept,
			source: Source,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<string> => {
			const { info } = await ctx.get(Workspace, { workspace: session as WorkspaceId });
			const at = { title: plain(info.value.name), before: box.branch };
			const branch = await bringBack(name, box.making, source, at);
			await keep(session, { branch }, ctx);

			return branch;
		};

		const stop = async (session: string, name: docker.Name, box: Kept, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const source = box.filled ? await checkout(box).catch(() => undefined) : undefined;

			if (source !== undefined) {
				const isNew = await keepSafe(name, box.making, source);

				if (isNew && box.making.returns && box.removedAt === 0) {
					await bring(session, name, box, source, ctx);
				}
			}

			await docker.stop(name);
			setRunning(session, false);
			parts.forget(session);
		};

		const tendOne = async (session: string, at: number, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const box = await kept.get(session, ctx);

			if (box === undefined) {
				return;
			}

			const name = await nameOf(session, box, ctx);

			if (box.removedAt > 0) {
				if (at - box.removedAt >= KEPT_MS) {
					await docker.removeFiles(name);
					await kept.retire(session, ctx);

					await sessions.change(
						(draft) => void Object.assign(draft, { all: draft.all.filter((other) => other !== session) }),
						ctx,
					);
				} else if (running.value.includes(session)) {
					await stop(session, name, box, ctx);
				}

				return;
			}

			if (!running.value.includes(session)) {
				return;
			}

			if (!usedAt.has(session) || (await isWorking(session, ctx)) || (await docker.hasTerminal(name))) {
				usedAt.set(session, at);
			} else if (at - (usedAt.get(session) ?? 0) >= box.making.stopMinutes * MINUTE) {
				await stop(session, name, box, ctx);
			}
		};

		const tend = async (at: number, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const byRunner = await sessionsByRunner(ctx);
			const pi = await things.pi({}, ctx);

			await Promise.all([...byRunner].map(async ([runner, all]) => tendThose(all, runner, pi, at, ctx)));
		};

		const sessionsByRunner = async (ctx: Ctx<PiRoamPrincipal>): Promise<ReadonlyMap<string, readonly string[]>> => {
			const boxes = await Promise.all(
				sessions.value.all.map(async (session) => ({
					session,
					runner: (await kept.get(session, ctx))?.making.runner ?? "",
				})),
			);

			const grouped = Map.groupBy(boxes, ({ runner }) => runner);
			counts.set([...grouped].map(([runner, all]) => ({ runner, sandboxes: all.length })));

			return new Map([...grouped].map(([runner, all]) => [runner, all.map(({ session }) => session)]));
		};

		const tendThose = async (
			all: readonly string[],
			runner: string,
			pi: string,
			at: number,
			ctx: Ctx<PiRoamPrincipal>,
		): Promise<void> => {
			// What a runner runs goes on while it is away.
			if (runner !== "" && !hub.isConnected(runner)) {
				return;
			}

			// Without Docker nothing runs, and nothing can be tended.
			const now = await docker.running(hub.engineOf(runner), pi).catch(() => undefined);
			running.set([...running.value.filter((session) => !all.includes(session)), ...(now ?? [])]);

			if (now === undefined) {
				return;
			}

			for (const session of all.filter((one) => !turns.isBusy(one))) {
				await inTurn(session, async () => tendOne(session, at, ctx)).catch((error: unknown) => {
					reportError(`${sandboxesPlugin.name}: tending the sandbox of session ${session} failed`, error, ctx);
				});
			}
		};

		const updateParts = async (session: string, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			const isRunning = (): boolean => running.value.includes(session) && !starting.has(session);

			if (added.value.length === 0 || !isRunning()) {
				return;
			}

			const { box, name } = await boxOf(session, ctx);
			await parts.again(session, isRunning, async (...script) => docker.shellIn(name, box.tree, ...script));
		};

		/** Apart from the tending, which a slow plugin mustn't hold up. */
		const updateAll = async (ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
			await Promise.all(
				running.value
					.filter((session) => !parts.isBusy(session) && !starting.has(session))
					.map(async (session) =>
						updateParts(session, ctx).catch((error: unknown) => {
							reportError(
								`${sandboxesPlugin.name}: updating the sandbox of session ${session} failed`,
								error,
								ctx,
							);
						}),
					),
			);
		};

		self.onLive(async (ctx) => {
			const ended = untilAborted(ctx).catch(() => undefined);

			while (ctx.abortSignal?.aborted !== true) {
				await tend(Date.now(), ctx).catch((error: unknown) => {
					reportError(`${sandboxesPlugin.name}: tending the sandboxes failed`, error, ctx);
				});

				void updateAll(ctx);

				let timer: NodeJS.Timeout | undefined;

				const minute = new Promise<void>((resolve) => {
					timer = setTimeout(resolve, MINUTE);
				});

				await Promise.race([minute, ended]);
				clearTimeout(timer);
			}
		});

		return {
			kept,
			running: self.derive([running], ([all]) => all),
			counts: self.derive([counts], ([all]) => all),
			parts: self.derive([partsNow], ([all]) => all),
			updateParts: async ({ session }, ctx) => {
				await updateParts(session, ctx);

				return null;
			},
			make: async ({ session, name: sandbox, making, source }, ctx) =>
				inTurn(session, async () => {
					await sessions.change(
						(draft) => void draft.all.push(...(draft.all.includes(session) ? [] : [session])),
						ctx,
					);

					const from = source === "" ? undefined : await sourceOf(source);
					const tree = from?.tree ?? (source === "" ? docker.WORK : `${docker.WORK}/${basename(source)}`);
					await keep(session, { name: sandbox, making, source, tree }, ctx);
					await sessionsByRunner(ctx);

					return from === undefined || from.below === "" ? tree : `${tree}/${from.below}`;
				}),
			ready: async ({ session }, ctx) =>
				inTurn(session, async () => {
					const { box, name } = await boxOf(session, ctx);

					try {
						await started(session, name, box, ctx);
					} catch (error) {
						const problem = error instanceof Error ? error.message : String(error);
						await keep(session, { problem }, ctx);
						throw error;
					}

					return !box.filled;
				}),
			look: async ({ session }, ctx) =>
				inTurn(session, async () => {
					const { box, name } = await boxOf(session, ctx);
					const source = await checkout(box);

					return source === undefined ? { commits: 0, files: [], more: 0 } : look(name, box.making, source);
				}),
			bringBack: async ({ session }, ctx) =>
				inTurn(session, async () => {
					const { box, name } = await boxOf(session, ctx);
					const source = await checkout(box);

					if (source === undefined) {
						throw invalid("args", "An empty sandbox has no folder to bring work back to.");
					}

					return bring(session, name, box, source, ctx);
				}),
			removed: async ({ session }, ctx) => {
				if (sessions.value.all.includes(session)) {
					await keep(session, { removedAt: Date.now() }, ctx);
					void inTurn(session, async () => tendOne(session, Date.now(), ctx)).catch(() => undefined);
				}

				return null;
			},
			tend: async ({ at }, ctx) => {
				await tend(at, ctx);
				await updateAll(ctx);

				return null;
			},
		};
	});
}

const plain = (name: string): string =>
	name
		.normalize("NFKD")
		.toLowerCase()
		.replace(/\p{M}+/gu, "")
		.replace(/[^a-z0-9]+/gu, "-")
		.replace(/^(?=.{41})(.{1,40})-.*$/u, "$1")
		.slice(0, 40)
		.replace(/^-+|-+$/gu, "") || "work";
