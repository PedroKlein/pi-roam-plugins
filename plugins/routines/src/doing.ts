// What a draft has its runs do, whichever way it says it.
import type { Draft, Level, Step } from "../contract.ts";

type Doing = Pick<Draft, "command" | "level" | "prompt" | "steps">;

const LEVELS: readonly Level[] = ["read", "edit", "commands"];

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

/** The step that `step` can send its work back to: those before it, but no approval, as nothing changes there. */
export const backTo = (steps: readonly Step[], step: Step): readonly string[] =>
	steps
		.slice(0, steps.indexOf(step))
		.filter(({ kind }) => kind !== "approval")
		.map(({ name }) => name);
