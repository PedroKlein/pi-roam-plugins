import type { Found } from "../contract.ts";

const LINES_SHOWN = 60;
const LINE_MAX = 300;

/** The `git` arguments that search a checkout's tracked files for `text`, an extended regular expression. */
export function searchArgs(text: string): readonly string[] {
	return ["grep", "-n", "-I", "-E", "-e", text];
}

/** The lines of a search's output, as many as an agent is shown. */
export function foundIn(out: string): Omit<Found, "path"> {
	const lines = out.split("\n").filter((line) => line !== "");

	return {
		lines: lines.slice(0, LINES_SHOWN).map((line) => line.slice(0, LINE_MAX)),
		more: lines.length > LINES_SHOWN,
	};
}
