// The agent of a routine: each run is a session of its own in the routine, shared with the people there.
import {
	arr,
	bool,
	type FacetHost,
	forbidden,
	int,
	invalid,
	obj,
	opt,
	type PiRoamPrincipal,
	type SessionId,
	type Static,
	str,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Agent } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { followSession, messageOf, NEW_TALK, openSession, stopSession, tellSession } from "./agent-run.ts";
import { filled } from "./blanks.ts";
import { inSandbox } from "./machine.ts";
import type { ServerCtx } from "./people.ts";

const OVER_KEPT = 10;

const Task = obj({ prompt: str(), rounds: int(), model: opt(ModelChoice) });

const TaskValue = routinesPlugin.thingValue(Agent, "task", {
	version: 2,
	schema: Task,
	empty: { prompt: "", rounds: 1 },
	migrate: (old) => old as Static<typeof Task>,
});

const Made = obj({ run: str(), session: str(), round: int(), answered: int(), failed: int(), over: bool() });

type Made = Static<typeof Made>;

/**
 * The session of each run, the newest first, stored before its message goes, the time of the newest answer it was told
 * to go on after, and of the failure it was told to go on after (0: none yet).
 */
const MadeValue = routinesPlugin.thingValue(Agent, "made", {
	version: 2,
	schema: arr(Made),
	empty: [],
	migrate: (old) => {
		const one = old as unknown as Omit<Made, "over">;

		return one.run === "" ? [] : [{ ...one, over: false }];
	},
});

/** `all` with a new one: those under way, and enough of the others to answer again after a crash. */
function withMade(all: readonly Made[], next: Made): Made[] {
	const over = new Set(all.filter((each) => each.over).slice(0, OVER_KEPT));

	return [next, ...all.filter((each) => !each.over || over.has(each))];
}

/** Serves every routine's agent. */
export function serveAgents(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Agent, {
		values: [TaskValue, MadeValue],
		making: async ({ thing, input }, ctx) => {
			await TaskValue.start(thing, input, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const task = TaskValue.at(self, thing);
			const made = MadeValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);

			/** Only for the rules: `begin` takes whom a run works as on trust. */
			const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, ctx: ServerCtx): Promise<T> => {
				if (caller.kind !== "server") {
					throw forbidden("Only the routine's own clock does this.");
				}

				return runtime.value.host.root(work, ctx);
			};

			const madeFor = (run: string): Made | undefined => made.value.value.find((each) => each.run === run);

			const change = async (run: string, next: Partial<Made>, ctx: ServerCtx): Promise<void> => {
				await made.update((all) => all.map((each) => (each.run === run ? { ...each, ...next } : each)), ctx);
			};

			return {
				label: () => self.derive([task.value], ([{ prompt }]) => prompt.split("\n", 1)[0] ?? ""),
				task: () => task.value,
				setTask: async (next, ctx) => task.update(() => next, ctx),
				begin: async ({ run, text, person, values, at }, given) =>
					asServer(async (ctx) => {
						const { prompt, model } = task.value.value;
						let now = madeFor(run);

						if (now === undefined) {
							const routine = (await ctx.get(Workspace, { workspace })).info.value.name;
							// The branch a sandbox brings back is called as its session.
							const name = (await inSandbox({ workspace, at }, ctx)) ? routine : "";
							const session = await openSession({ workspace, person, model, at, name }, ctx);
							const next: Made = { ...NEW_TALK, run, session, over: false };
							await made.update((all) => withMade(all, next), ctx);
							now = next;
						}

						await tellSession(run, now, messageOf(filled(prompt, values), text), ctx);

						return { session: now.session as SessionId };
					}, given),
				follow: async ({ run, said }, given) =>
					asServer(async (ctx) => {
						const talk = madeFor(run);

						if (talk === undefined) {
							throw invalid("args", "This run isn't known here.");
						}

						const { rounds } = task.value.value;
						const keep = async (next: Partial<Made>): Promise<void> => change(run, next, ctx);

						const followed = await followSession(
							{ key: run, talk, rounds, said, runtime: runtime.value, change: keep },
							ctx,
						);

						if (followed.state !== "running" && followed.state !== "asks") {
							await keep({ over: true });
						}

						return followed;
					}, given),
				halt: async ({ run }, given) =>
					asServer(async (ctx) => {
						const mine = madeFor(run);

						if (mine !== undefined) {
							await stopSession(mine.session, ctx);
							await change(run, { over: true }, ctx);
						}

						return null;
					}, given),
			};
		},
	});
}
