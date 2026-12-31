// How a thread's work gets back: when its run ends, the coordinator gets what it answered and what people said there.
// What a report covers is told by the last entry reported, so nothing is lost or told twice across a restart.
import {
	contribute,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	reportError,
	type SessionId,
	until,
	untilAborted,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { type Outcome, Report } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { failureOf, readSince } from "./run.ts";
import { isAsking, isBusy, placed, type ServerCtx } from "./standing.ts";
import { Store } from "./store.ts";
import { reportText } from "./words.ts";

const FOLLOWED = 1000;

/** Follows every thread while the plugin runs. */
export function serveReports(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, coordinatorPlugin.id("reports"), (self) => {
		const store = self.get(Store, {});
		const runtime = self.registry(ServerRuntime);
		const all = self.liveQuery(store.threads.all, {}, { first: FOLLOWED });

		/** Reports what `session` did since its last report, if its work has ended; the coordinator when that is archived. */
		const report = async (
			session: SessionId,
			summary: SessionSummary | null,
			heardAt: number,
			ctx: ServerCtx,
		): Promise<SessionId | undefined> => {
			const row = await store.thread({ session }, ctx);

			if (row === null || summary === null || isBusy(summary)) {
				return undefined;
			}

			const since = await readSince(session, summary.main, row.seen, ctx);

			if (!since.ran && summary.run === "idle") {
				return undefined;
			}

			const [thread, coordinator] = [await placed(session, ctx), await placed(row.coordinator, ctx)];

			if (since.last === row.seen || thread === undefined) {
				return undefined;
			}

			if (coordinator === undefined) {
				return row.coordinator;
			}

			// Someone made it Private: what is said there is no longer for everyone who reads the coordinator.
			if (thread.hidden && !coordinator.hidden) {
				return undefined;
			}

			const asking = await isAsking(runtime.value, session, ctx);

			const why = summary.run === "failed" ? await failureOf(session, summary.main, ctx) : "";
			const outcome = outcomeOf(summary.run, asking);
			const answer = why === "" ? since.answer : why;

			await (await ctx.get(SessionControl, { session: row.coordinator })).send(
				{
					text: reportText({ session, name: thread.name, folder: row.folder, outcome, answer, said: since.said }),
					entry: { kind: Report.kind, data: { session, outcome, answer } },
					author: { kind: "plugin", plugin: coordinatorPlugin.name, name: thread.name },
					requestId: `report:${session}:${String(since.last)}`,
					whenBusy: "followUp",
				},
				ctx,
			);

			await store.reported({ session, seen: since.last, heardAt, asking }, ctx);

			return undefined;
		};

		self.onLive(async (ctx) => {
			const following = new Set<SessionId>();

			/** Waits until `session` is in the place of `other`. */
			const backBeside = async (other: SessionId, session: SessionId): Promise<void> =>
				runtime.value.host.root(async (root) => {
					const parent = (await placed(other, root))?.parent;

					if (parent === undefined || parent === null) {
						throw invalid("args", "Both are archived.");
					}

					const { children } = await root.get(Workspace, { workspace: parent });
					await until(children, ({ rows: list }) => list.some(({ workspace }) => workspace === session), root);
				}, ctx);

			const follow = async (session: SessionId): Promise<void> =>
				runtime.value.host.root(async (root) => {
					const { activity } = await root.get(Workspace, { workspace: session });

					if (activity === undefined) {
						return;
					}

					const watched = await activity.watch(root);
					let turn = Promise.resolve();
					let isWaiting = false;

					const look = (): void => {
						const { touchedAt, summary } = watched.value;

						turn = turn
							.then(async () =>
								runtime.value.host.root(
									async (own) => report(session, summary as SessionSummary | null, touchedAt, own),
									root,
								),
							)
							.then((archived) => {
								if (archived !== undefined && !isWaiting) {
									isWaiting = true;

									void backBeside(session, archived)
										.then(look, () => undefined)
										.finally(() => {
											isWaiting = false;
										});
								}
							})
							.catch((error: unknown) => {
								if (root.abortSignal?.aborted !== true) {
									reportError("coordinator: a report", error, root);
								}
							});
					};

					watched.start(async () => {
						look();

						return Promise.resolve();
					});

					const row = await store.thread({ session }, root);

					if (row !== null && watched.value.touchedAt > row.heardAt) {
						look();
					}

					await untilAborted(root);
				}, ctx);

			const rows = await all.watch(ctx);

			const followAll = (): void => {
				for (const { session, coordinator } of rows.value.rows) {
					if (!following.has(session)) {
						following.add(session);

						// An archived session refuses: it is followed again once it is back, or once the rows change.
						void follow(session)
							.catch(async () => {
								await backBeside(coordinator, session);
								await follow(session);
							})
							.catch(() => following.delete(session));
					}
				}
			};

			rows.start(async () => {
				followAll();

				return Promise.resolve();
			});

			followAll();
			await untilAborted(ctx);
		});
	});
}

function outcomeOf(run: SessionSummary["run"], asking: boolean): Outcome {
	if (run === "failed" || run === "stopped") {
		return run;
	}

	return asking ? "asks" : "answered";
}
