// What a plan's steps say together: pure, for every facet.
import type { Step } from "../contract.ts";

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
