const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

/**
 * A `SKILL.md`'s name and description from its front matter (single-line values; quotes dropped), and whether it is
 * only for the person to ask for (`disable-model-invocation: true`).
 */
export function skillHeader(text: string): {
	readonly name: string;
	readonly description: string;
	readonly manual: boolean;
} {
	const front = FRONT_MATTER.exec(text)?.[1] ?? "";

	const field = (key: string): string => {
		const line = new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(front)?.[1] ?? "";

		return line.trim().replace(/^["']|["']$/g, "");
	};

	return {
		name: field("name"),
		description: field("description"),
		manual: field("disable-model-invocation").toLowerCase() === "true",
	};
}
