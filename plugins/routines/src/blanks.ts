// The blanks of a routine: what a run has for each, and how that gets into a prompt and a command.
import type { Blank, Values } from "../contract.ts";

/** `text` with the value of each blank it names. */
export const filled = (text: string, values: Values): string =>
	text.replace(/\{\{\s*([a-z][a-z0-9_]*)\s*\}\}/g, (whole, key: string) => {
		const known = values.find((each) => each.key === key);

		return known === undefined ? whole : known.value;
	});

/** What a run has for `blanks` when whoever started it said `given`. */
export const valuesOf = (blanks: readonly Blank[], given: Values): Values =>
	blanks.map(({ key, value, ask }) => ({
		key,
		value: (ask ? given.find((each) => each.key === key)?.value : undefined) ?? value,
	}));

/** Why `values` can't be used for a run, or nothing. */
export function valuesProblem(blanks: readonly Blank[], given: Values): string | undefined {
	const stranger = given.find(({ key }) => blanks.every((blank) => blank.key !== key || !blank.ask));

	if (stranger !== undefined) {
		return `It doesn't ask for "${stranger.key}".`;
	}

	const values = valuesOf(blanks, given);
	const said = ({ key }: Blank): string => values.find((each) => each.key === key)?.value ?? "";
	const empty = blanks.filter((blank) => said(blank).trim() === "");

	if (empty.length > 0) {
		return `Fill in ${empty.map(({ label }) => label).join(", ")} first.`;
	}

	const wrong = blanks.find((blank) => blank.choices.length > 0 && !blank.choices.includes(said(blank)));

	return wrong === undefined ? undefined : `${wrong.label} is one of: ${wrong.choices.join(", ")}.`;
}

/** Why a routine can't have `blanks`, or nothing. */
export function blanksProblem(blanks: readonly Blank[]): string | undefined {
	const twice = blanks.find(({ key }, index) => blanks.findIndex((each) => each.key === key) !== index);

	return twice === undefined ? undefined : `Two blanks are called "${twice.key}".`;
}
