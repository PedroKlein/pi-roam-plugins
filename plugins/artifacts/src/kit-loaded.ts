// The icons and fonts of the looks, as a page loads them once.
import { KIT } from "../contract.ts";
import type { Kit } from "./dress.ts";

let kit: Promise<Kit> | undefined;

export async function loadKit(): Promise<Kit> {
	kit ??= fetch(KIT).then(async (answer) => {
		if (!answer.ok) {
			throw new Error(`The icons and fonts didn't load (${String(answer.status)}).`);
		}

		return (await answer.json()) as Kit;
	});

	kit.catch(() => {
		kit = undefined;
	});

	return kit;
}
