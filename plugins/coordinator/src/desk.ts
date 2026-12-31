// A desk on the server: starts threads, gives them more to do, and says how they stand.
import { homedir } from "node:os";
import {
	type FacetHost,
	forbidden,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type SessionId,
	type Static,
	sessionOf,
	str,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type LocationChoiceInput, SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { Desk, type DeskId, type Standing, THREADS_AT_ONCE, type Thread } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { needNone } from "./one-per-place.ts";
import { Roster } from "./roster.ts";
import { readSince } from "./run.ts";
import { isAsking, isWorking, placed, type ServerCtx, summaryOf } from "./standing.ts";
import { Store, type ThreadRow } from "./store.ts";
import { briefText } from "./words.ts";
import { branchOf, makeWorktree } from "./worktree.ts";

const LISTED = 500;

/** Who made the desk: a Private coordinator's threads are theirs, or nobody could open them. */
const OwnerValue = coordinatorPlugin.thingValue(Desk, "owner", { version: 1, schema: str(), empty: "" });

const threadOf = ({ session, task, repo, branch, folder, started, asking }: ThreadRow): Thread => ({
	session,
	task,
	repo,
	branch,
	folder,
	started,
	asking,
});

/** Serves every desk. */
export function serveDesks(host: FacetHost<PiRoamPrincipal>): void {
	const turns = new Map<DeskId, Promise<unknown>>();

	/** One start or message at a time for a desk, so each counts what the last one began. */
	const inTurn = async <T>(desk: DeskId, work: () => Promise<T>): Promise<T> => {
		const next = (turns.get(desk) ?? Promise.resolve()).then(work, work);
		turns.set(desk, next);

		return next;
	};

	thingServer(host, Desk, {
		values: [OwnerValue],
		making: async ({ thing, workspace, by }, ctx) => {
			const { kind } = (await ctx.get(Workspace, { workspace })).info.value;

			if (kind !== SessionWorkspace.name) {
				throw invalid("args", "A coordinator is a session: make one in a session.");
			}

			if (by.kind !== "person") {
				throw forbidden("A person makes a coordinator.");
			}

			const session = sessionOf(workspace);
			await needNone(session, by.person, ctx);
			await OwnerValue.start(thing, by.person, ctx);
			await (await ctx.get(Roster, {})).put({ desk: thing, session }, ctx);
		},
		deleted: async (thing, ctx) => {
			await (await ctx.get(Store, {})).clear({ desk: thing }, ctx);
			await (await ctx.get(Roster, {})).forget({ desk: thing }, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const store = self.get(Store, {});
			const runtime = self.registry(ServerRuntime);
			const own = sessionOf(workspace);
			const owner = OwnerValue.at(self, thing);

			/** Runs `work` as the server, for the coordinator's own agents alone. */
			const asCoordinator = async <T>(work: (ctx: ServerCtx) => Promise<T>, given: ServerCtx): Promise<T> => {
				if (caller.kind !== "agent" || caller.session !== own) {
					throw forbidden("Only the coordinator's own agents do this.");
				}

				return runtime.value.host.root(work, given);
			};

			const rows = async (ctx: ServerCtx): Promise<readonly ThreadRow[]> =>
				(await store.threads.of.page({ desk: thing }, LISTED, ctx)).items;

			const mine = async (session: SessionId, ctx: ServerCtx): Promise<ThreadRow> => {
				const row = await store.thread({ session }, ctx);

				if (row?.desk !== thing) {
					throw invalid("args", "That isn't one of your threads.");
				}

				return row;
			};

			const needRoom = async (ctx: ServerCtx): Promise<void> => {
				const working = await Promise.all((await rows(ctx)).map(async (row) => isWorking(row, ctx)));

				if (working.filter(Boolean).length >= THREADS_AT_ONCE) {
					throw invalid(
						"args",
						`${String(THREADS_AT_ONCE)} threads work already. Do this again when the next report comes.`,
					);
				}
			};

			const say = async (session: SessionId, text: string, requestId: string, ctx: ServerCtx): Promise<void> => {
				await store.given({ session, givenAt: Date.now() }, ctx);

				try {
					const author = { kind: "agent", session: own, name: "Coordinator" } as const;
					const control = await ctx.get(SessionControl, { session });
					await control.send({ text, author, requestId, whenBusy: "steer" }, ctx);
				} catch (error) {
					await store.given({ session, givenAt: 0 }, ctx);
					throw error;
				}
			};

			return {
				threads: () =>
					self.derive([self.liveQuery(store.threads.of, { desk: thing }, { first: LISTED })], ([list]) =>
						list.rows.map(threadOf),
					),
				start: async ({ name, task, repo, branch, folder, call }, given) =>
					inTurn(thing, async () =>
						asCoordinator(async (ctx) => {
							const before = (await rows(ctx)).find((row) => row.call === call);

							if (before !== undefined) {
								return threadOf(before);
							}

							if (repo !== undefined && folder !== undefined) {
								throw invalid("args", "Give `repo` or `folder`, not both.");
							}

							await needRoom(ctx);
							const here = await placed(workspace, ctx);

							if (here === undefined || here.parent === null) {
								throw invalid("args", "The coordinator's session is archived.");
							}

							const worktree = repo === undefined ? undefined : { repo, branch: branch ?? branchOf(name) };

							const path =
								worktree === undefined
									? folder?.replace(/^~(?=\/|$)/, homedir())
									: await makeWorktree(worktree.repo, worktree.branch);

							const maker = here.hidden
								? ({ kind: "person", person: owner.value.value as PersonId } as const)
								: PLUGIN;

							const { workspace: made } = await makeWorkspace(
								await ctx.get(Things, {}),
								SessionWorkspace,
								{
									workspace: here.parent,
									name,
									input: {
										shared: !here.hidden,
										...(path === undefined ? {} : { location: await locationOf(path, here.parent, ctx) }),
									},
									by: maker,
								},
								ctx,
							);

							const row: ThreadRow = {
								session: sessionOf(made),
								desk: thing,
								coordinator: own,
								task: firstLine(task),
								repo: worktree?.repo ?? "",
								branch: worktree?.branch ?? "",
								folder: path ?? "",
								started: true,
								call,
								seen: 0,
								heardAt: 0,
								asking: false,
								givenAt: 0,
							};

							await store.put(row, ctx);
							await say(row.session, briefText(task, worktree, path), `start:${call}`, ctx);

							return threadOf(row);
						}, given),
					),
				tell: async ({ session, message, call }, given) =>
					inTurn(thing, async () =>
						asCoordinator(async (ctx) => {
							if (!(await isWorking(await mine(session, ctx), ctx))) {
								await needRoom(ctx);
							}

							await say(session, message, `tell:${call}`, ctx);

							return null;
						}, given),
					),
				stop: async ({ session }, given) =>
					asCoordinator(async (ctx) => {
						await mine(session, ctx);

						return (await ctx.get(SessionControl, { session })).stop({}, ctx);
					}, given),
				look: async (_args, given) =>
					asCoordinator(
						async (ctx) =>
							Promise.all(
								(await rows(ctx)).map(async (row) => {
									const { session, task, repo, branch, folder } = row;
									const name = (await placed(session, ctx))?.name;
									const state = name === undefined ? "gone" : await stateOf(runtime.value, row, ctx);

									return { session, name: name ?? "", state, task, repo, branch, folder } as const;
								}),
							),
						given,
					),
				answers: async ({ session, entries }, given) =>
					asCoordinator(async (ctx) => {
						await mine(session, ctx);

						return (await ctx.get(SessionControl, { session })).answer({ entries }, ctx);
					}, given),
				follow: async ({ session }, given) => {
					// Refused where the caller themself isn't let in.
					const { parent } = (await given.get(Workspace, { workspace: session })).info.value;

					return runtime.value.host.root(async (ctx) => {
						if (session === own || parent !== (await placed(workspace, ctx))?.parent) {
							throw invalid("args", "Only a session beside the coordinator can report to it.");
						}

						// Two coordinators that hear of each other's every answer would never stop.
						if (await isCoordinator(session, ctx)) {
							throw invalid("args", "A coordinator doesn't report to another one.");
						}

						const known = await store.thread({ session }, ctx);

						if (known !== null && known.desk !== thing) {
							throw invalid("args", "It reports to another coordinator.");
						}

						const summary = await summaryOf(session, ctx);

						// What it said before isn't news.
						const seen = summary === null ? 0 : (await readSince(session, summary.main, 0, ctx)).last;

						if (known === null) {
							await store.put(
								{
									session,
									desk: thing,
									coordinator: own,
									task: "",
									repo: "",
									branch: "",
									folder: "",
									started: false,
									call: "",
									seen,
									heardAt: 0,
									asking: false,
									givenAt: 0,
								},
								ctx,
							);
						}

						return null;
					}, given);
				},
				unfollow: async ({ session }, given) =>
					runtime.value.host.root(async (ctx) => {
						await mine(session, ctx);
						await store.forget({ session }, ctx);

						return null;
					}, given),
			};
		},
	});
}

const PLUGIN = { kind: "plugin", plugin: coordinatorPlugin.name } as const;

export async function isCoordinator(session: SessionId, ctx: ServerCtx): Promise<boolean> {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: Desk.name, from: "here" });

	return (await until(list, () => true, ctx)).rows.length > 0;
}

async function stateOf(
	runtime: ServerRuntime,
	row: ThreadRow,
	ctx: ServerCtx,
): Promise<Static<typeof Standing>["state"]> {
	if (await isWorking(row, ctx)) {
		return "working";
	}

	if (await isAsking(runtime, row.session, ctx)) {
		return "waiting for a person";
	}

	const run = (await summaryOf(row.session, ctx))?.run;

	return run === "failed" || run === "stopped" ? run : "idle";
}

const firstLine = (task: string): string => (task.trim().split("\n", 1)[0] ?? "").slice(0, 200);

async function locationOf(folder: string, workspace: WorkspaceId, ctx: ServerCtx): Promise<LocationChoiceInput> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: ThisDevice.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;

	return { kind: "folder", location: { machine: row?.thing as MachineId, folder } };
}
