// What Guide's page shows: the first page, or one plugin's.
import type { RouteShape } from "@earendil-works/pi-roam/v1/web";
import { isPlugin, type PluginId } from "./catalog.ts";

export const guideRoute: RouteShape<PluginId | undefined> = {
	parse: ([first, ...inner]) => {
		if (first === undefined) {
			return { value: undefined, inner };
		}

		return isPlugin(first) ? { value: first, inner } : undefined;
	},
	format: (id) => (id === undefined ? [] : [id]),
};
