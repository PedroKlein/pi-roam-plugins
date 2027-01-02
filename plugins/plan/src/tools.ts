// The agents' tools on plans. A script's settled call keeps only its `subject`, so each tool's is what its card shows.
import {
	agentTool,
	arr,
	type Ctx,
	described,
	idOf,
	int,
	invalid,
	map,
	NO_THING,
	obj,
	opt,
	type PiRoamPrincipal,
	ShareList,
	str,
	ThingsList,
	unknown,
	until,
	WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	makeAsAgents,
	type SessionObjects,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { CHANGES, NewStep, Note, PlanId, PlanKind, type Step, StepId, StepStatus } from "../contract.ts";
import { followUp } from "./asking.ts";
import { found } from "./edits.ts";
import { templateTools } from "./follow.ts";
import { answerers } from "./people.ts";
import { type ScriptHost, scriptTools, Which } from "./scripts.ts";
import { freeSteps, isFinished, partsOf } from "./steps.ts";
import { subjectOf, type Told, tellChange } from "./told.ts";

const Free = described(arr(StepId), "Steps that can start now");

const BY_NAME = (verb: string) => agentTool(PlanKind.name, verb);

/** In every prompt, which keeps only its first 120 characters or so. */
export const PLAN_DESCRIPTION =
	"Plans people watch, for work of several steps, not a short task. A script can run one: subagents share a step, a " +
	"person reviews it.";

/** `api()` shows it with the tools while it has at most 400 characters. */
export const PLAN_INSTRUCTIONS =
	"Mark a step `doing` before you work on it and `done` as soon as it is, not all at the end. People are asked for " +
	"`yours` steps and their answer comes as a message: go on meanwhile. A subagent marks its own step: give it the " +
	"plan's id and the step's. For work larger than a session, make the plan in a place above: each session takes a " +
	"step. For work a template covers, `follow` it.";

export function planTools(objects: SessionObjects, harness: ScriptHost["harness"]): readonly CodeModeTool[] {
	const { here, agent } = objects;

	const named = async (plan: PlanId | undefined, ctx: Ctx<PiRoamPrincipal>) =>
		plan ?? ownPlan(here.info.value.workspace, ctx);

	return [
		...scriptTools({ ...objects, planOf: named, harness }),
		...templateTools(objects),
		defineTool({
			name: "make",
			description:
				`Makes a plan in your session, or in a place above for the sessions there to share (${WORKSPACE_FROM}). ` +
				"Each step has a short `id` in kebab case. `doneWhen` is the check that tells a step is done, `after` the ids " +
				"of the steps to finish first. A step is `yours` when only a person can do it: everyone here is asked, or " +
				"`who` alone, by name. A script waits at a `review` step for a person's look.",
			parameters: obj({
				title: described(str({ min: 1, max: 120 }), "What the plan gets done"),
				steps: arr(NewStep, { min: 1, max: 100 }),
				workspace: opt(WorkspaceId),
			}),
			structuredOutputSchema: obj({ plan: PlanId, free: Free }),
			subject: subjectOf,
			execute: async ({ title, steps: asked, workspace }, api, context) => {
				const { plan, made } = await chord(async (ctx) => {
					const steps = await identified(asked, here.info.value.workspace, ctx);
					const id = await makeAsAgents(here, workspace, PlanKind, { name: title, input: { steps } }, ctx);
					const ref = await getThingWith(PlanKind, id, "edit", ctx);

					return { plan: id, made: [...ref.steps.value] };
				}, context);

				await followUp(plan, { steps: made, withdraw: [] }, api, context);

				const yours = made.filter((step) => step.yours && step.who === undefined).length;
				const told: Told = { kind: "made", plan, steps: made.length, yours };

				return { ...answered({ plan, free: idsOf(freeSteps(made)) }), details: { told } };
			},
		}),
		defineTool({
			name: "step",
			description:
				"Says where a step is: `doing` when you start it and as it goes on, `stuck`, `done`, `skipped`, or `todo` to " +
				"put it back.",
			parameters: obj({
				step: StepId,
				status: StepStatus,
				note: opt(
					described(
						Note,
						"One line for people: how far it is, what is in the way, what came out with its proof (a commit, a " +
							"test result), or why it is skipped",
					),
				),
				part: opt(described(str({ max: 120 }), "Only for a subagent a script gave a part to")),
				plan: Which,
			}),
			structuredOutputSchema: obj({ free: Free }),
			subject: subjectOf,
			execute: async ({ step, status, note, part, plan }, api, context) => {
				const marked = await chord(async (ctx) => {
					const id = await named(plan, ctx);
					const ref = await getThingWith(PlanKind, id, "edit", ctx);
					const now = found(ref.steps.value, step);
					const before = now.status;
					const main = withTicks(agent, "read")?.main.value === conversationKey(api.conversationId);

					if (part === undefined && !main && partsOf(now).some(({ endedAt }) => endedAt === undefined)) {
						throw invalid(
							"args",
							`A script runs "${step}". Give the \`part\` you were told, also when it is "".`,
						);
					}

					const mark = {
						step,
						status,
						...(note === undefined ? {} : { note }),
						conversation: conversationKey(api.conversationId),
						...(part === undefined ? {} : { part }),
					};

					return { id, before, edited: await ref.mark(mark, ctx) };
				}, context);

				const { id, before, edited } = marked;
				await followUp(id, edited, api, context);

				const told: Told = {
					kind: "step",
					plan: id,
					step,
					title: found(edited.steps, step).title,
					status,
					fresh: part === undefined && before !== status,
					finished: isFinished(edited.steps),
				};

				return { ...answered({ free: idsOf(freeSteps(edited.steps)) }), details: { told } };
			},
		}),
		defineTool({
			name: "change",
			description: "Changes the plan when the work turns out different: adds steps, edits open ones, skips others.",
			parameters: obj({ ...CHANGES, why: described(Note, "What you learned, in a line for people"), plan: Which }),
			structuredOutputSchema: obj({ free: Free }),
			subject: subjectOf,
			execute: async ({ plan, ...change }, api, context) => {
				const changed = await chord(async (ctx) => {
					const id = await named(plan, ctx);
					const ref = await getThingWith(PlanKind, id, "edit", ctx);

					const { add, edit } = change;
					const at = here.info.value.workspace;

					const whole = {
						...change,
						...(add === undefined ? {} : { add: await identified(add, at, ctx) }),
						...(edit === undefined ? {} : { edit: await identified(edit, at, ctx) }),
					};

					return { id, edited: await ref.change(whole, ctx) };
				}, context);

				const { id, edited } = changed;
				await followUp(id, edited, api, context);

				return {
					...answered({ free: idsOf(freeSteps(edited.steps)) }),
					details: { told: tellChange(id, change, edited.steps) },
				};
			},
		}),
		defineTool({
			name: "read",
			description:
				"Reads a whole plan: its steps as `make` took them, each with its `status`, a `note` on what came out, the " +
				"`parts` of a script and the `comments` of people.",
			parameters: obj({ plan: Which }),
			structuredOutputSchema: obj({ plan: PlanId, title: str(), done: int(), steps: arr(map(unknown())) }),
			replay: "safe",
			execute: async ({ plan }, _api, context) =>
				answered(
					await chord(async (ctx) => {
						const id = await named(plan, ctx);
						const ref = await getThingWith(PlanKind, id, "read", ctx);
						const steps = [...ref.steps.value];

						return {
							plan: id,
							title: ref.name.value,
							done: steps.filter((step) => step.status === "done").length,
							steps,
						};
					}, context),
				),
		}),
	];
}

/** `steps` with the id of each person they name, of those who can answer in `session`. */
async function identified<S extends { readonly who?: string | undefined }>(
	steps: readonly S[],
	session: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<S[]> {
	if (steps.every(({ who }) => who === undefined)) {
		return [...steps];
	}

	const { list } = await ctx.get(ShareList, { workspace: session, thing: NO_THING });
	const people = answerers((await until(list, () => true, ctx)).rows);

	return steps.map((step) => {
		const { who } = step;

		if (who === undefined) {
			return step;
		}

		const asked = people.filter(
			({ person, name }) => person === who || name.toLowerCase() === who.trim().toLowerCase(),
		);

		const [one] = asked;

		if (one === undefined || asked.length > 1) {
			const known = people.map(({ person, name }) => `${name} (${person})`).join(", ");

			throw invalid(
				"args",
				`${one === undefined ? "Nobody here is called" : "Several people here are called"} "${who}". ` +
					`Give one of these by name or id: ${known}.`,
			);
		}

		return { ...step, who: one.person };
	});
}

/** The newest plan of `session` itself. */
async function ownPlan(session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<PlanId> {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: PlanKind.name, from: "" });
	const { rows } = await until(list, () => true, ctx);
	const row = rows.at(-1);
	const plan = row === undefined ? undefined : idOf(PlanKind, row);

	if (plan === undefined) {
		throw invalid("args", `Your session has no plan. Make one with ${BY_NAME("make")}, or give \`plan\`.`);
	}

	return plan;
}

function idsOf(steps: readonly Step[]): string[] {
	return steps.filter((step) => !step.yours).map(({ id }) => id);
}
