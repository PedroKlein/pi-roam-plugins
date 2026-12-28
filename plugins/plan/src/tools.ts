// The agents' tools on plans. A script's settled call keeps only its `subject`, so each tool's is what its card shows.
import {
	agentTool,
	arr,
	type Ctx,
	described,
	idOf,
	int,
	invalid,
	type JsonValue,
	NO_THING,
	obj,
	opt,
	type PiRoamPrincipal,
	ShareList,
	str,
	ThingsList,
	until,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
	WORKSPACE_FROM,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { CHANGES, NewStep, Note, PlanId, PlanKind, type Step, StepId, StepStatus, Steps } from "../contract.ts";
import { followUp } from "./asking.ts";
import { answerers } from "./people.ts";
import { freeSteps, isFinished } from "./steps.ts";
import { Told, tellChange } from "./told.ts";

const Which = opt(described(PlanId, "The plan's id. Omit for your session's own, its newest."));

const Free = described(arr(StepId), "Steps that can start now.");

const BY_NAME = (verb: string) => agentTool(PlanKind.name, verb);

export const PLAN_DESCRIPTION =
	"Plans: steps you keep current while you work, shown to the people beside the chat. Make one for work of several " +
	"steps, never for a short task.";

export const PLAN_INSTRUCTIONS =
	`Make a plan with ${BY_NAME("make")}, then keep it true: ${BY_NAME("step")} with \`doing\` before you work on a ` +
	"step and `done` with what came out as soon as it is done, not all at the end. Several steps may be under way at " +
	`once. When the work turns out different, ${BY_NAME("change")} the plan and say why. Mark a step \`yours: true\` ` +
	"when only a person can do it (sign in, decide, check a device), and name them in `who` when it is for one of the " +
	"people here: they are asked in their Inbox once it is free, and the answer comes to you as a message, so never " +
	"wait for it. A subagent marks its own step: give it the " +
	"plan's id and the step's. For work larger than one session, make the plan in a place above with `workspace`: each " +
	"step is then taken by a session, which keeps its own plan for it. The plan is finished once every step is done or " +
	"skipped.";

export function planTools({ here }: SessionObjects): readonly CodeModeTool[] {
	const named = async (plan: PlanId | undefined, ctx: Ctx<PiRoamPrincipal>) =>
		plan ?? ownPlan(here.info.value.workspace, ctx);

	return [
		defineTool({
			name: "make",
			description:
				"Makes a plan in your session, or in a place above to share it with the sessions there " +
				`(${WORKSPACE_FROM}). Answers its id and the steps that can start now. ${MAKER_NOTE}`,
			parameters: obj({
				title: described(str({ min: 1, max: 120 }), "What the plan gets done, in a few words."),
				steps: described(arr(NewStep, { min: 1, max: 100 }), "The steps, in the order you mean to work."),
				workspace: opt(WorkspaceId),
			}),
			structuredOutputSchema: obj({ told: Told, free: Free }),
			subject: subjectOf,
			execute: async ({ title, steps: asked, workspace }, api, context) => {
				const { plan, made } = await chord(async (ctx) => {
					const steps = await identified(asked, here.info.value.workspace, ctx);
					const id = await makeAsAgents(here, workspace, PlanKind, { name: title, input: { steps } }, ctx);
					const ref = await getThingWith(PlanKind, id, "edit", ctx);

					return { plan: id, made: [...ref.steps.value] };
				}, context);

				await followUp(plan, { steps: made, withdraw: [] }, api, context);

				return answered({
					told: {
						kind: "made",
						plan,
						steps: made.length,
						yours: made.filter((step) => step.yours && step.who === undefined).length,
					},
					free: idsOf(freeSteps(made)),
				});
			},
		}),
		defineTool({
			name: "step",
			description:
				"Says where a step is: `doing` when you start it (again with a `note` as it goes on), `stuck` when " +
				"something is in the way, `done`, `skipped`, or `todo` to put it back.",
			parameters: obj({
				step: StepId,
				status: StepStatus,
				note: opt(
					described(
						Note,
						"One line for the person. doing: how far it is. stuck: what is in the way. done: what came out, with " +
							"the proof (a commit, a test result). skipped: why.",
					),
				),
				plan: Which,
			}),
			structuredOutputSchema: obj({ told: Told, free: Free }),
			subject: subjectOf,
			execute: async ({ step, status, note, plan }, api, context) => {
				const marked = await chord(async (ctx) => {
					const id = await named(plan, ctx);
					const ref = await getThingWith(PlanKind, id, "edit", ctx);
					const before = ref.steps.value.find((each) => each.id === step)?.status;

					const mark = {
						step,
						status,
						...(note === undefined ? {} : { note }),
						conversation: conversationKey(api.conversationId),
					};

					return { id, before, edited: await ref.mark(mark, ctx) };
				}, context);

				const { id, before, edited } = marked;
				await followUp(id, edited, api, context);

				return answered({
					told: {
						kind: "step",
						plan: id,
						step,
						title: edited.steps.find((each) => each.id === step)?.title ?? step,
						status,
						fresh: before !== status,
						finished: isFinished(edited.steps),
					},
					free: idsOf(freeSteps(edited.steps)),
				});
			},
		}),
		defineTool({
			name: "change",
			description:
				"Changes the plan when the work turns out different: adds steps, edits open ones, skips those not needed " +
				"any more. The person sees it with your `why`.",
			parameters: obj({ ...CHANGES, why: described(Note, "What you learned, in a line."), plan: Which }),
			structuredOutputSchema: obj({ told: Told, free: Free }),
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

				return answered({ told: tellChange(id, change, edited.steps), free: idsOf(freeSteps(edited.steps)) });
			},
		}),
		defineTool({
			name: "read",
			description: "Reads a whole plan: every step with its notes, what came out and what people wrote on it.",
			parameters: obj({ plan: Which }),
			structuredOutputSchema: obj({ plan: PlanId, title: str(), done: int(), steps: Steps }),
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

/** What a call's card needs, from its answer. */
function subjectOf(_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> {
	const told = (outcome?.structuredOutput as { told?: Told } | undefined)?.told;

	return told === undefined ? {} : { told };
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
