const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

/**
 * A `SKILL.md`'s name and description from its front matter: single-line values (quotes dropped) or `>` and `|` blocks,
 * as pi reads them.
 */
export function skillHeader(text: string): {
	readonly name: string;
	readonly description: string;
} {
	const lines = (FRONT_MATTER.exec(text)?.[1] ?? "").split(/\r?\n/);

	const field = (key: string): string => {
		const at = lines.findIndex((line) => line.startsWith(`${key}:`));

		if (at === -1) {
			return "";
		}

		const first = (lines[at] ?? "").slice(key.length + 1).trim();
		const end = lines.findIndex((line, i) => i > at && /^\S/.test(line));
		const under = lines.slice(at + 1, end === -1 ? undefined : end);

		if (/^[|>][+-]?\d*$/.test(first)) {
			return block(first.startsWith("|"), under);
		}

		return first.replace(/^["']|["']$/g, "");
	};

	return {
		name: field("name"),
		description: field("description"),
	};
}

/** A block value: its lines less their common indent, kept (`literal`, `|`) or folded with spaces (`>`). */
function block(literal: boolean, under: readonly string[]): string {
	const indent = Math.min(...under.filter((l) => l.trim() !== "").map((l) => /^\s*/.exec(l)?.[0].length ?? 0));
	const lines = under.map((line) => line.slice(indent));

	return (literal ? lines.join("\n") : lines.map((line) => (line === "" ? "\n" : line)).join(" ")).trim();
}
