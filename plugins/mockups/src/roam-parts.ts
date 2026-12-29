// Pi Roam's parts as the agent looks them up: all of them in short, or a few with their attributes.
import { invalid } from "@earendil-works/pi-roam/v1";
import { ROAM_PARTS } from "./roam-parts.generated.ts";

const familyOf = (tag: string): string => tag.split(".")[0] ?? tag;

/** The parts named, with their attributes; every part with what it is for when none is named. */
export function partsText(asked: readonly string[] | undefined): string {
	const tags = Object.keys(ROAM_PARTS);

	if (asked === undefined || asked.length === 0) {
		return [...Map.groupBy(tags, familyOf)].map(([family, pieces]) => familyText(family, pieces)).join("\n");
	}

	const wanted = asked.map((name) => name.replace(/^<|>$/gu, "").replace(/^(?!ui-)/u, "ui-"));
	const unknown = wanted.filter((name) => !tags.some((tag) => tag === name || familyOf(tag) === name));

	if (unknown.length > 0) {
		throw invalid("args", `No such parts: ${unknown.join(", ")}. Ask without \`parts\` for all of them.`);
	}

	return tags
		.filter((tag) => wanted.includes(tag) || wanted.includes(familyOf(tag)))
		.map(partText)
		.join("\n");
}

function familyText(family: string, pieces: readonly string[]): string {
	const about = ROAM_PARTS[`${family}.root`]?.about ?? ROAM_PARTS[family]?.about ?? "";
	const inner = pieces.filter((piece) => piece !== family).map((piece) => piece.slice(family.length));

	return `${family}${inner.length === 0 ? "" : ` (${inner.join(" ")})`}: ${about.split(". ")[0] ?? ""}`;
}

function partText(tag: string): string {
	const part = ROAM_PARTS[tag];
	const attributes = Object.entries(part?.attributes ?? {}).map(([name, about]) => `  ${name}: ${about}`);

	return [`<${tag}> ${part?.about ?? ""}`.trim(), ...attributes].join("\n");
}
