// Several steps in place of one agent or command, one after the other. Where a run is, is stored before anything is
// done about it, so a restart goes on where it was and starts no step twice.
import {
	arr,
	bool,
	type FacetHost,
	forbidden,
	int,
	invalid,
	nul,
	obj,
	oneOf,
	PersonId,
	type PiRoamPrincipal,
	Request,
	type RequestId,
	type Static,
	str,
	union,
	Workspace,
} from "@earendil-works/pi-roam/v1";
import { Location } from "@earendil-works/pi-roam/v1/harness";
import { RequestOutcomeOf, raiseAsServer, ServerRuntime, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import {
	type Approval,
	Approve,
	type Followed,
	MARK,
	type Said,
	type Step,
	Steps,
	StepsList,
	Values,
} from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { followSession, messageOf, NEW_TALK, openSession, stopSession, tellSession } from "./agent-run.ts";
import { filled } from "./blanks.ts";
import { blockOf } from "./block.ts";
import { CUT_OFF, commandRuns } from "./command-run.ts";
import { asPerson, type ServerCtx, whoIs } from "./people.ts";
import { lastResult, nextOf, type StepEnd, told } from "./walk.ts";

/** Ended runs whose steps can still be looked at. */
const KEPT = 20;

const Went = obj({ ...MARK, report: str() });

const Going = obj({
	run: str(),
	person: PersonId,
	at: union([Location, nul()]),
	values: Values,
	/** What started it. */
	text: str(),
	steps: StepsList,
	went: arr(Went),
	/** Where the last of `went` is in `steps`. */
	step: int(),
	/** Whether that one was set off. */
	begun: bool(),
	talk: obj({ round: int(), answered: int(), failed: int() }),
	request: union([str<RequestId>(), nul()]),
	end: union([obj({ state: oneOf("done", "nothing", "failed", "stopped"), note: str(), report: str() }), nul()]),
});

/** A run on its way through the steps. */
type Going = Static<typeof Going>;

const StepsValue = routinesPlugin.thingValue(Steps, "step-list", { version: 1, schema: StepsList, empty: [] });

/** The newest first. */
const GoingValue = routinesPlugin.thingValue(Steps, "walks", { version: 1, schema: arr(Going), empty: [] });

/** `going` at the start of the step at `step`. */
function entered(going: Going, step: number): Going {
	const next = going.steps[step];

	if (next === undefined) {
		return going;
	}

	const { name, kind } = next;
	const mark = { name, at: step, kind, state: "running", session: null, note: "", report: "", cost: 0 } as const;

	return { ...going, step, begun: false, talk: NEW_TALK, request: null, went: [...going.went, mark] };
}

/** `going` with `change` to how its step goes. */
const marked = (going: Going, change: Partial<Going["went"][number]>): Going => ({
	...going,
	went: going.went.map((each, index) => (index === going.went.length - 1 ? { ...each, ...change } : each)),
});

/** `going` once its step ended: at the next one, or at its own end. */
function moved(going: Going, end: StepEnd): Going {
	const now = marked(going, end);
	const next = nextOf(now.steps, now.went, now.step, end);

	if ("step" in next) {
		return entered(now, next.step);
	}

	const { ends, note, report } = next;

	return over({ ...now, end: { state: ends, note, report } });
}

/** `going` with only what people still read. */
const over = (going: Going): Going => ({
	...going,
	text: "",
	went: going.went.map((each) => ({ ...each, report: "" })),
});

function withGoing(all: readonly Going[], next: Going): Going[] {
	const kept = new Set(all.filter(({ end }) => end !== null).slice(0, KEPT));

	return [next, ...all.filter((each) => each.end === null || kept.has(each))];
}

/** Serves the steps of every routine that has some. */
export function serveSteps(host: FacetHost<PiRoamPrincipal>): void {
	const commands = commandRuns(host, "step-commands");

	thingServer(host, Steps, {
		values: [StepsValue, GoingValue],
		making: async ({ thing, input }, ctx) => {
			await StepsValue.start(thing, input.steps, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const steps = StepsValue.at(self, thing);
			const all = GoingValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			const machines = self.registry(MachineConnections);

			const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, ctx: ServerCtx): Promise<T> => {
				if (caller.kind !== "server") {
					throw forbidden("Only the routine's own clock does this.");
				}

				return runtime.value.host.root(work, ctx);
			};

			const known = (run: string): Going | undefined => all.value.value.find((each) => each.run === run);

			const keep = async (run: string, change: (going: Going) => Going, ctx: ServerCtx): Promise<void> => {
				await all.update((now) => now.map((each) => (each.run === run ? change(each) : each)), ctx);
			};

			/** Sets off the step that `going` is at. Set off again after a crash, it isn't done twice. */
			const begin = async (going: Going, step: Step, key: string, ctx: ServerCtx): Promise<void> => {
				const { run, person, at, values, text, went } = going;
				const session = went.at(-1)?.session ?? null;

				if (step.kind === "agent") {
					if (session === null) {
						const { model, name } = step;
						const made = await openSession({ workspace, person, model, at, name }, ctx);
						await keep(run, (now) => marked(now, { session: made }), ctx);

						return;
					}

					const message = [messageOf(filled(step.prompt, values), text), told(step, went)];
					const words = message.filter((part) => part !== "").join("\n\n");
					await tellSession(key, { ...going.talk, session }, words, ctx);
					await keep(run, (now) => ({ ...now, begun: true }), ctx);

					return;
				}

				if (step.kind === "command") {
					// Before it starts: nobody knows how far one got that a crash cut off.
					await keep(run, (now) => ({ ...now, begun: true }), ctx);
					const variables = [...values, { key: "step_text", value: lastResult(went).text }];
					const order = { command: step.command, workspace, person, at, values: variables, text };
					await commands.start(key, order, runtime.value, machines.value);

					return;
				}

				const { name } = (await ctx.get(Workspace, { workspace })).info.value;
				const { kind, from, text: said } = lastResult(went);
				const before = went.findLast((each) => each.session !== null)?.session ?? null;

				const { request } = await raiseAsServer(
					await ctx.get(Things, {}),
					Approve,
					{
						workspace,
						input: {
							routine: workspace,
							name,
							step: step.name,
							from,
							said: kind === "command" ? blockOf(said) : said,
							session: before,
							...(step.back === undefined ? {} : { back: step.back }),
						},
						why: "",
						by: { kind: "plugin", plugin: routinesPlugin.name },
						key,
					},
					ctx,
				);

				await keep(run, (now) => ({ ...marked(now, { state: "asks" }), begun: true, request }), ctx);
			};

			/** How the step that was set off goes, or its end. */
			const look = async (
				going: Going,
				step: Step,
				key: string,
				said: Said | null,
				ctx: ServerCtx,
			): Promise<StepEnd | undefined> => {
				if (step.kind === "command") {
					const stands = commands.stands(key);

					if (stands === "running") {
						return undefined;
					}

					if (stands === undefined) {
						return { state: "failed", note: CUT_OFF, report: "" };
					}

					const { state, note, text } = stands;

					return { state: state === "refused" ? "back" : state, note, report: text === note ? "" : text };
				}

				if (step.kind === "approval") {
					return going.request === null ? undefined : approved(going.request, ctx);
				}

				const session = going.went.at(-1)?.session ?? "";

				const { state, note, report, cost } = await followSession(
					{
						key,
						talk: { ...going.talk, session },
						rounds: step.rounds ?? 1,
						said,
						runtime: runtime.value,
						change: async ({ round, answered, failed }) =>
							keep(
								going.run,
								(now) => ({
									...now,
									talk: {
										round: round ?? now.talk.round,
										answered: answered ?? now.talk.answered,
										failed: failed ?? now.talk.failed,
									},
								}),
								ctx,
							),
					},
					ctx,
				);

				const open = state === "running" || state === "asks";
				await keep(going.run, (now) => marked(now, { cost, ...(open ? { state } : {}) }), ctx);

				if (open) {
					return undefined;
				}

				return { state: said?.result === "failed" ? "back" : state, note, report: report ?? "" };
			};

			/** Does what there is to do for `going` now; whether that was its step's end. */
			const advanced = async (going: Going, said: Said | null, ctx: ServerCtx): Promise<boolean> => {
				const step = going.steps[going.step];

				if (step === undefined) {
					return false;
				}

				const key = `${going.run}:${String(going.went.length)}`;

				if (!going.begun) {
					await begin(going, step, key, ctx);

					return false;
				}

				const end = await look(going, step, key, said, ctx);

				if (end === undefined) {
					return false;
				}

				await keep(going.run, (now) => moved(now, end), ctx);
				commands.forget(key);

				return true;
			};

			const standing = (going: Going): Followed => {
				const cost = going.went.reduce((sum, each) => sum + each.cost, 0);

				if (going.end !== null) {
					const { state, note, report } = going.end;

					return { state, note, cost, ...(report === "" ? {} : { report }) };
				}

				const step = going.steps[going.step];
				const mark = going.went.at(-1);

				return {
					state: mark?.state === "asks" ? "asks" : "running",
					note: "",
					cost,
					session: mark?.session ?? null,
					step: mark?.name ?? "",
					approval: step?.kind === "approval",
					...(step?.kind === "agent" && step.level !== undefined ? { level: step.level } : {}),
				};
			};

			return {
				label: () => self.derive([steps.value], ([list]) => list.map(({ name }) => name).join(", ")),
				steps: () => steps.value,
				walks: () =>
					self.derive([all.value], ([list]) =>
						list.map(({ run, steps: { length }, went }) => ({
							run,
							of: length,
							marks: went.map(({ report: _report, ...mark }) => mark),
						})),
					),
				setSteps: async (next, ctx) => steps.update(() => next.steps, ctx),
				begin: async ({ run, text, person, values, at }, given) =>
					asServer(async (ctx) => {
						if (known(run) === undefined) {
							const fresh: Going = {
								...{ run, person, at, values, text, steps: steps.value.value, went: [], step: 0, begun: false },
								...{ talk: NEW_TALK, request: null, end: null },
							};

							if (fresh.steps.length === 0) {
								throw invalid("args", "It has no steps.");
							}

							await all.update((now) => withGoing(now, entered(fresh, 0)), ctx);
						}

						return { session: null };
					}, given),
				follow: async ({ run, said }, given) =>
					asServer(async (ctx) => {
						const going = known(run);

						if (going === undefined) {
							throw invalid("args", "This run isn't known here.");
						}

						const moves = going.end === null && (await advanced(going, said, ctx));
						const next = moves ? known(run) : undefined;

						// The next step waits for nothing but the clock.
						if (next?.end === null) {
							await advanced(next, null, ctx);
						}

						return standing(known(run) ?? going);
					}, given),
				halt: async ({ run }, given) =>
					asServer(async (ctx) => {
						const going = known(run);

						if (going?.end !== null) {
							return null;
						}

						const end = { state: "stopped", note: "", report: "" } as const;
						await keep(run, (now) => over({ ...marked(now, { state: "stopped" }), end }), ctx);
						const session = going.went.at(-1)?.session ?? null;
						const { request, person } = going;
						commands.cancel(`${run}:${String(going.went.length)}`);

						if (session !== null) {
							await stopSession(session, ctx);
						}

						if (request !== null) {
							const answer = { how: "stop", comment: "" } satisfies Approval;

							await asPerson(
								runtime.value,
								await whoIs(person, ctx),
								async (mine) => (await mine.get(Request, { request })).answer?.({ answer }, mine),
								ctx,
							);
						}

						return null;
					}, given),
			};
		},
	});
}

/** What people said to a request, once they did. */
async function approved(request: RequestId, ctx: ServerCtx): Promise<StepEnd | undefined> {
	const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;

	if (outcome.kind === "open") {
		return undefined;
	}

	const [answer] = outcome.kind === "resolved" ? outcome.answers : [];

	if (answer === undefined) {
		return { state: "stopped", note: "Nobody said to go on", report: "" };
	}

	const { how, comment } = answer.answer as Approval;
	const { name } = await whoIs(answer.person, ctx);
	const said = { on: "said to go on", back: "sent it back", stop: "stopped it" }[how];
	const note = `${name} ${said}`;

	return {
		state: ({ on: "done", back: "back", stop: "stopped" } as const)[how],
		note: comment === "" ? note : `${note}: ${comment.split("\n", 1)[0] ?? ""}`.slice(0, 300),
		report: comment === "" ? "" : `${note}: ${comment}`,
	};
}
