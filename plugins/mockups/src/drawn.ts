// What a screen's frame gets to draw: a plain screen as it was written, one of Pi Roam's on the page it is shown on.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { Look, Screen } from "../contract.ts";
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

export async function drawnFrom(html: string, look: Static<typeof Look>, stage: Stage, title: string): Promise<Drawn> {
	if (look === "plain") {
		return { html, head: "", scheme: "light", faults: [] };
	}

	return drawnOnRoam(html, stage, title);
}
