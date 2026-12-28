// What a plan's steps say together: pure, for every facet.
import type { Part, Step } from "../contract.ts";

export function isClosed({ status }: Step): boolean {
	return status === "done" || status === "skipped";
}

/** The steps `step` still waits for. */
export function waitsFor(step: Step, steps: readonly Step[]): Step[] {
	return steps.filter((each) => step.after.includes(each.id) && !isClosed(each));
}

/** The steps that can start now, the person's included. */
export function freeSteps(steps: readonly Step[]): Step[] {
	return steps.filter((step) => step.status === "todo" && waitsFor(step, steps).length === 0);
}

export function isFinished(steps: readonly Step[]): boolean {
	return steps.every(isClosed);
}

/** The steps that wait for `step`. */
export function heldBy(step: Step, steps: readonly Step[]): Step[] {
	return steps.filter((each) => each.after.includes(step.id) && !isClosed(each));
}

/** When the last step closed; 0 while one is open. */
export function finishedAt(steps: readonly Step[]): number {
	return isFinished(steps) ? Math.max(0, ...steps.map((step) => step.endedAt ?? 0)) : 0;
}

/** Whether a script split `step` between subagents, rather than one doing the whole of it. */
export function isSplit(step: Step): boolean {
	return step.parts?.some(({ name }) => name !== "") ?? false;
}

/** The parts of `step` in its newest round. */
export function partsOf({ parts = [], round = 1 }: Step): Part[] {
	return parts.filter((part) => part.round === round);
}

export function failedParts(step: Step): Part[] {
	return partsOf(step).filter(({ status }) => status === "stuck");
}

/** Whether the script still waits for the subagent of a part. */
export function isOpen({ endedAt }: Part): boolean {
	return endedAt === undefined;
}

/** Every step that must be done before `step`, near or far. */
export function stepsBefore(step: Step, steps: readonly Step[]): Set<Step> {
	const before = new Set<Step>();
	const left = [step];

	for (let each = left.pop(); each !== undefined; each = left.pop()) {
		for (const earlier of steps) {
			if (each.after.includes(earlier.id) && !before.has(earlier)) {
				before.add(earlier);
				left.push(earlier);
			}
		}
	}

	return before;
}

/** What a person last wrote when they sent the work of `step` back, while it is worked on again. */
export function wishFor(step: Step, steps: readonly Step[]): Step["sentBack"] {
	if ((step.round ?? 1) === 1) {
		return undefined;
	}

	return steps
		.filter((each) => each.sentBack !== undefined && stepsBefore(each, steps).has(step))
		.map(({ sentBack }) => sentBack)
		.toSorted((a, b) => (a?.at ?? 0) - (b?.at ?? 0))
		.at(-1);
}
