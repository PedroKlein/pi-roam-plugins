// A look in words, as an agent reads it before it draws: short by default, a part or a good screen whole when asked.
import { invalid } from "@earendil-works/pi-roam/v1";
import type { Style, System, Token } from "../contract.ts";

export interface Asked {
	readonly parts?: readonly string[] | undefined;
	readonly screen?: string | undefined;
	readonly css?: boolean | undefined;
}

export function brief(system: System, name: string, tuned: Style["tuned"], { parts, screen, css }: Asked): string {
	if (screen !== undefined) {
		const found = system.screens.find(({ title }) => title === screen);

		if (found === undefined) {
			throw invalid("args", `There is no good screen "${screen}". There is: ${titlesOf(system)}.`);
		}

		return `<!-- ${found.title}, ${String(found.width)}x${String(found.height)} -->\n${found.html}`;
	}

	if (parts !== undefined) {
		return parts.map((part) => partText(system, part)).join("\n\n");
	}

	if (css === true) {
		return system.css;
	}

	const rules = Map.groupBy(system.rules, ({ kind }) => kind);

	return [
		`# ${name}`,
		system.about,
		`Shows ${system.scheme} by default${system.tokens.some(({ dark }) => dark !== undefined) ? ", and has the other version too" : ""}.`,
		"## Tokens, as CSS variables",
		...[...Map.groupBy(system.tokens, ({ kind }) => kind)].map(
			([kind, tokens]) => `${kind}: ${tokens.map((token) => tokenText(token, tuned)).join("; ")}`,
		),
		"## Parts (ask for one by name to get its HTML)",
		...system.parts.map(({ name: part, about }) => `- ${part}${about === undefined ? "" : `: ${about}`}`),
		...(["words", "always", "never"] as const).flatMap((kind) => {
			const texts = rules.get(kind) ?? [];

			return texts.length === 0 ? [] : [`## ${TITLE[kind]}`, ...texts.map(({ text }) => `- ${text}`)];
		}),
		system.screens.length === 0 ? "" : `## Good screens (ask for one with \`screen\`)\n${titlesOf(system)}`,
	]
		.filter((text) => text !== "")
		.join("\n");
}

const TITLE = { words: "Words", always: "Always", never: "Never" } as const;

const titlesOf = ({ screens }: System): string =>
	screens.map(({ title, width, height }) => `"${title}" (${String(width)}x${String(height)})`).join(", ");

function tokenText({ name, value, about, choices }: Token, tuned: Style["tuned"]): string {
	const own = tuned.find((each) => each.name === name)?.value;

	return [
		`--${name} ${own ?? value}`,
		own === undefined ? "" : ` (tried here; the look has ${value})`,
		about === undefined ? "" : ` (${about})`,
		choices === undefined ? "" : ` [or ${choices.map((each) => `${each.label} ${each.value}`).join(", ")}]`,
	].join("");
}

function partText({ parts }: System, name: string): string {
	const part = parts.find((each) => each.name.toLowerCase() === name.toLowerCase());

	if (part === undefined) {
		throw invalid("args", `There is no part "${name}". There is: ${parts.map((each) => each.name).join(", ")}.`);
	}

	return [
		`${part.name}${part.about === undefined ? "" : `: ${part.about}`}`,
		...part.states.map(({ label, html }) => `${label}:\n${html}`),
	].join("\n");
}
