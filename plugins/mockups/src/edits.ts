// Exact replacements in a screen's HTML, so that a small change doesn't write the whole screen again.
import { invalid } from "@earendil-works/pi-roam/v1";

/** `html` with each edit made in turn; refused when an `old` isn't there exactly once. */
export function edited(html: string, edits: readonly { readonly old: string; readonly new: string }[]): string {
	return edits.reduce((now, { old, new: next }, index) => {
		const count = now.split(old).length - 1;

		if (count !== 1) {
			const found = count === 0 ? "isn't there" : `stands ${String(count)} times`;

			throw invalid("args", `Edit ${String(index + 1)}: its \`old\` text ${found}. Nothing was changed.`);
		}

		return now.replace(old, () => next);
	}, html);
}
