// What a draft has its runs do, whichever way it says it.
import type { Draft, Level, Step } from "../contract.ts";
import { blanksProblem } from "./blanks.ts";
import { stepsProblem } from "./walk.ts";

type Doing = Pick<Draft, "command" | "level" | "prompt" | "steps">;

/** From the least to the most. */
export const LEVELS: readonly Level[] = ["read", "edit", "commands"];

/** Whether a model is asked anything. */
export const hasAgent = ({ command, steps }: Doing): boolean =>
	steps === undefined ? command === undefined : steps.some(({ kind }) => kind === "agent");

/** The most that any of its agents may do on the machine. */
export function mostOf({ steps, level }: Doing): Level {
	const levels = steps?.map((step) => (step.kind === "agent" ? (step.level ?? level) : "read")) ?? [level];

	return LEVELS.findLast((each) => levels.includes(each)) ?? "read";
}

/** Whether it runs commands of its own, which no ban stops. */
export const hasCommand = ({ command, steps }: Doing): boolean =>
	steps === undefined ? command !== undefined : steps.some(({ kind }) => kind === "command");

/** Whether its agents would change the same files at the same time. A command says itself what it changes. */
export const clashes = (draft: Draft): boolean =>
	(draft.atOnce ?? 1) > 1 && draft.apart !== true && hasAgent(draft) && mostOf(draft) !== "read";

/** What is wrong with what `draft` does, whoever wrote it, or nothing. */
export function draftProblem(draft: Draft): string | undefined {
	const { prompt, command, steps, blanks } = draft;
	const nothing = (command ?? prompt).trim() === "" ? "It has nothing to do yet." : undefined;
	const same = "Several runs that change files at the same time need their own copy of the code: `apart`.";

	return (
		(steps === undefined ? nothing : stepsProblem(steps)) ??
		blanksProblem(blanks) ??
		(clashes(draft) ? same : undefined)
	);
}

/** The step that `step` can send its work back to: those before it, but no approval, as nothing changes there. */
export const backTo = (steps: readonly Step[], step: Step): readonly string[] =>
	steps
		.slice(0, steps.indexOf(step))
		.filter(({ kind }) => kind !== "approval")
		.map(({ name }) => name);
