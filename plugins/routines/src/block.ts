// What a command printed, for the places that read Markdown.
import { REPORT_MAX } from "../contract.ts";

/** `text` as a block that keeps its lines. One line needs none. */
export function blockOf(text: string): string {
	if (!text.includes("\n")) {
		return text;
	}

	const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map(({ length }) => length));
	const fence = "`".repeat(Math.min(longest + 1, 100));

	return `${fence}\n${text.slice(-(REPORT_MAX - 2 * fence.length - 2))}\n${fence}`;
}
