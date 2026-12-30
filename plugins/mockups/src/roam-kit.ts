// What the page needs to draw a part of a plugin on Pi Roam's own pages. It is large, so the page asks for it once it
// draws one, instead of loading it with every page of Pi Roam's.
import { ROAM_PAGES } from "./roam-pages.generated.ts";
import { ROAM_PARTS } from "./roam-parts.generated.ts";

export interface RoamKit {
	readonly pages: Readonly<Record<"session" | "list" | "phone" | "phoneChat", string>>;
	/** The attributes each part has, by its tag. */
	readonly attributes: Readonly<Record<string, string[]>>;
}

export function roamKit(): RoamKit {
	return {
		pages: ROAM_PAGES,
		attributes: Object.fromEntries(
			Object.entries(ROAM_PARTS).map(([tag, { attributes }]) => [tag, Object.keys(attributes)]),
		),
	};
}
