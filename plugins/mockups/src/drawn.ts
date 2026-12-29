// What a screen's frame gets to draw: a plain screen as it was written, one of Pi Roam's on the page it is shown on.
import type { Static } from "@earendil-works/pi-roam/v1";
import { KIT, type Look, type Screen, type Style } from "../contract.ts";
import { dressFor, type Kit, schemeOf } from "./dress.ts";
import { drawnOnRoam } from "./roam-draw.tsx";

/** The pages of Pi Roam's own a plugin's part is shown on. */
export const STAGES = ["session", "sessionDark", "list", "phone"] as const;

export type Stage = (typeof STAGES)[number];

export interface Drawn {
	readonly html: string;
	readonly head: string;
	readonly scheme: string;
	readonly faults: readonly string[];
}

const DESKTOP = { w: 1280, h: 860 } as const;
const PHONE = { w: 390, h: 844 } as const;

/** How large a screen shows. */
export function sizeOn({ look, width, height }: Screen, stage: Stage): { readonly w: number; readonly h: number } {
	if (look === "plain") {
		return { w: width, h: height };
	}

	return stage === "phone" ? PHONE : DESKTOP;
}

const NO_STYLE: Style = { from: { kind: "none" }, name: "", look: null, tuned: [] };

let kit: Promise<Kit> | undefined;

async function loadKit(): Promise<Kit> {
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

/** Draws a screen that looks as `style` says, or one of Pi Roam's on the page `stage`. */
export async function drawnFrom(
	html: string,
	look: Static<typeof Look>,
	{
		stage,
		title,
		style = NO_STYLE,
		isOther = false,
	}: {
		readonly stage: Stage;
		readonly title: string;
		readonly style?: Style;
		readonly isOther?: boolean;
	},
): Promise<Drawn> {
	if (look === "roam") {
		return drawnOnRoam(html, stage, title);
	}

	const { css, scheme, faults } = dressFor(style, html, schemeOf(style, isOther), await loadKit());

	return { html, head: css, scheme, faults };
}
