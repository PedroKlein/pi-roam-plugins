// What the server tells the page: the active theme as CSS properties of the page's root.
import { map, nul, obj, Server, str, union } from "@earendil-works/pi-roam/v1";
import { themesPlugin } from "./plugin.ts";

/** The active theme of the server's machine; `styles` is null without one the plugin can read. */
export const ActiveTheme = themesPlugin.remote("active", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { styles: union([map(str()), nul()]) },
});
