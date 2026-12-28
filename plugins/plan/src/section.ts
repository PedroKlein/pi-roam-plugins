// The plans in the main agent's prompt: the session's own while it has open steps, and those shared from above, short.
// It is sent again only when its text changes, so nothing in it counts time.
import { agentTool, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { PlanKind, type Step } from "../contract.ts";
import { failedParts, freeSteps, isClosed, isFinished, isSplit, partsOf, waitsFor } from "./steps.ts";

type Held = HeldThing<typeof PlanKind>;

export function planSection(plans: readonly Held[], { here, agent }: SessionObjects): PromptSection {
	return {
		key: "pedroklein-plan",
		render: ({ conversationId }) => {
			// A subagent works on what it was told to: the plan is its parent's to follow.
			if (withTicks(agent, "read")?.main.value !== conversationKey(conversationId)) {
				return undefined;
			}

			const session = here.info.value.workspace;
			const own = plans.filter((plan) => plan.workspace === session && plan.depth === 0).at(-1);

			const texts = plans.flatMap((plan) => {
				const steps = withTicks(plan.ref, "read")?.steps.value ?? [];

				if (isFinished(steps) || (plan.depth === 0 && plan !== own)) {
					return [];
				}

				return [plan === own ? ownText(plan, steps) : sharedText(plan, steps, session)];
			});

			return texts.length === 0 ? undefined : texts.join("\n\n");
		},
	};
}

function ownText(plan: Held, steps: readonly Step[]): string {
	return [
		`Your plan "${plan.ref.name.value}" (${plan.thing}), ${doneOf(steps)}. Open steps:`,
		...steps.filter((step) => !isClosed(step)).map((step) => stepText(step, steps)),
		`Keep it true with ${agentTool(PlanKind.name, "step")} as you go.`,
	].join("\n");
}

function sharedText(plan: Held, steps: readonly Step[], session: string): string {
	const taken = steps.filter((step) => step.by?.session === session && !isClosed(step));
	const free = freeSteps(steps).filter((step) => !step.yours);

	return [
		`Shared plan "${plan.ref.name.value}" (${plan.thing}), ${doneOf(steps)}, for the sessions of a place above yours.`,
		...(taken.length === 0
			? [
					free.length === 0
						? "No step is free."
						: `Free steps: ${free.map((step) => `${step.id} (${step.title})`).join("; ")}.`,
					"Take one only when asked to, or when your work is that step.",
				]
			: ["This session's part of it:", ...taken.map((step) => stepText(step, steps))]),
	].join("\n");
}

function stepText(step: Step, steps: readonly Step[]): string {
	const waits = waitsFor(step, steps).map(({ id }) => id);

	return [
		`- ${step.id} [${step.yours ? `${step.who === undefined ? "for a person here" : `for ${step.who.name}`}, ` : ""}${stateText(step, waits)}]: ${step.title}`,
		...(step.detail === undefined ? [] : [`  ${step.detail}`]),
		...(step.doneWhen === undefined ? [] : [`  Done when: ${step.doneWhen}`]),
		...(step.note === undefined ? [] : [`  Note: ${step.note}`]),
		...partsText(step),
		...(step.review === true
			? [
					`  Hold a script here with ${agentTool(PlanKind.name, "wait")}, in a loop that works on it again when sent back.`,
				]
			: []),
		...(step.sentBack === undefined
			? []
			: [`  ${step.sentBack.by?.name ?? "A person"} sent the work back: ${step.sentBack.text}`]),
		...step.comments.map(({ text, by }) => `  ${by?.name ?? "A person"} wrote: ${text}`),
	].join("\n");
}

/** What a script that stopped leaves to do. While one runs, the agent isn't asked, so this names no part at work. */
function partsText(step: Step): string[] {
	if (!isSplit(step)) {
		return [];
	}

	const done = partsOf(step).filter(({ status }) => status === "done");
	const failed = failedParts(step);

	return [
		`  Parts done, not to be run again: ${done.length === 0 ? "none" : done.map(({ name }) => name).join(", ")}`,
		...failed.map(({ name, note }) => `  Part failed: ${name}${note === undefined ? "" : ` (${note})`}`),
		...(failed.length === 0 ? [] : [`  Run the failed parts again with ${agentTool(PlanKind.name, "run")}.`]),
	];
}

function stateText({ status, request, who }: Step, waits: readonly string[]): string {
	if (status !== "todo") {
		return status;
	}

	if (waits.length > 0) {
		return `waits for ${waits.join(", ")}`;
	}

	return request === undefined ? "free" : `${who?.name ?? "everyone here"} was asked`;
}

function doneOf(steps: readonly Step[]): string {
	return `${String(steps.filter(isClosed).length)} of ${String(steps.length)} done`;
}
