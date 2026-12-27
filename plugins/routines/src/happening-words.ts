// What starts a routine beside a schedule, in words, the same for a person and an agent.
import type { Happening } from "../contract.ts";

const SESSION = {
	done: "When an agent here has answered",
	failed: "When a session here fails",
	asks: "When an agent here waits for a person",
} as const;

const ROUTINE = { ended: "ends", done: "ends well", failed: "fails" } as const;

/** `on` in words; `name` is the other routine's, once known. */
export const happeningWords = (on: Happening, name: string): string =>
	on.kind === "session" ? SESSION[on.is] : `When ${name || "another routine"} ${ROUTINE[on.is]}`;
