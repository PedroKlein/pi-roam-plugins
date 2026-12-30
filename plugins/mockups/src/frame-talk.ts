// What the canvas and a screen's frame tell each other. A screen's own script can send anything here, so the canvas
// checks what it gets.
import type { Part } from "../contract.ts";

/** Marks the messages of this plugin's frames. */
export const CHANNEL = "pedroklein.mockups";

/** A box in the screen's own pixels. */
export interface Box {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

/** A part with where it is now. */
export interface FoundPart {
	readonly part: Part;
	readonly box: Box;
}

/** What people typed or chose in the screens they pressed through, by its field's name. */
export type Values = Readonly<Record<string, string>>;

/** From the canvas: what to draw, which part is at a point, where parts are now, or that people may press things. */
export type ToFrame =
	| {
			readonly kind: "draw";
			readonly html: string;
			readonly head: string;
			readonly scheme: string;
			readonly values: Values;
	  }
	| { readonly kind: "at"; readonly id: number; readonly x: number; readonly y: number }
	| { readonly kind: "find"; readonly parts: readonly Part[] };

/** From a frame: it listens, it drew, the part at a point, where parts are, a press on something that leads
 * on, or Escape pressed in it. */
export type FromFrame =
	| { readonly kind: "ready" }
	| { readonly kind: "drawn"; readonly faults: readonly string[]; readonly height: number }
	| { readonly kind: "at"; readonly id: number; readonly found: FoundPart | null }
	| { readonly kind: "found"; readonly boxes: readonly (Box | null)[] }
	| { readonly kind: "go"; readonly to: string; readonly values: Values }
	| { readonly kind: "escape" };
