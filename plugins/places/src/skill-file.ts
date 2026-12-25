const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

/** A `SKILL.md`'s name and description from its front matter (single-line values; quotes dropped). */
export function skillHeader(text: string): { readonly name: string; readonly description: string } {
	const front = FRONT_MATTER.exec(text)?.[1] ?? "";

	const field = (key: string): string => {
		const line = new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(front)?.[1] ?? "";

		return line.trim().replace(/^["']|["']$/g, "");
	};

	return { name: field("name"), description: field("description") };
}
