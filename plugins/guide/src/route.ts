// What Guide's page shows: the first page, one plugin's, or what is left after the tour.
import type { RouteShape } from "@earendil-works/pi-roam/v1/web";
import { isPlugin, type PluginId } from "./catalog.ts";

export type Shown = PluginId | "more" | undefined;

export const guideRoute: RouteShape<Shown> = {
	parse: ([first, ...inner]) => {
		if (first === undefined) {
			return { value: undefined, inner };
		}

		return first === "more" || isPlugin(first) ? { value: first, inner } : undefined;
	},
	format: (id) => (id === undefined ? [] : [id]),
};
