// Where a screen shows, and how large.
import type { Screen } from "../contract.ts";

/** The pages of Pi Roam's own a plugin's part is shown on. */
export const STAGES = ["session", "sessionDark", "list", "phone"] as const;

export type Stage = (typeof STAGES)[number];

const DESKTOP = { w: 1280, h: 860 } as const;
const PHONE = { w: 390, h: 844 } as const;

/** How large a screen shows. */
export function sizeOn({ look, width, height }: Screen, stage: Stage): { readonly w: number; readonly h: number } {
	if (look === "plain") {
		return { w: width, h: height };
	}

	return stage === "phone" ? PHONE : DESKTOP;
}
