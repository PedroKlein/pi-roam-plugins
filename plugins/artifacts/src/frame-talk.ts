// What a page and a piece's frame tell each other. A piece's own script can send anything here, so the page checks what
// it gets.
import type { Part } from "../share/contract.ts";
import type { Values } from "../share/drawing.tsx";
import type { Box, FoundPart } from "../share/web.tsx";

/** Marks the messages of this plugin's frames. */
export const CHANNEL = "pedroklein.artifacts";

/** From the page: what to draw, which part is at a point, where parts are now, or that people may press things. */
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
 * on, or a key pressed in it. */
export type FromFrame =
	| { readonly kind: "ready" }
	| { readonly kind: "drawn"; readonly faults: readonly string[]; readonly height: number }
	| { readonly kind: "at"; readonly id: number; readonly found: FoundPart | null }
	| { readonly kind: "found"; readonly boxes: readonly (Box | null)[] }
	| { readonly kind: "go"; readonly to: string; readonly values: Values }
	| { readonly kind: "key"; readonly key: string };
