import { checkValue } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";
import { adhdPlugin } from "../plugin.ts";

/** What the side chat's tab shows: one of the side chats, or a new one. */
export type Spot = ConversationKey | "new";

/** The side chat's tab. */
export const SidePane = plugin(adhdPlugin.name).sidePart<Spot>("pane");

/** The Notes tab. */
export const NotesPane = plugin(adhdPlugin.name).sidePart<undefined>("notes");

/** The tab's piece of the address. */
export const spotRoute: RouteShape<Spot> = {
	parse: ([key, ...inner]) => {
		if (key === undefined || key === "new") {
			return { value: "new", inner };
		}

		return checkValue(ConversationKey, key) === undefined ? { value: key as ConversationKey, inner } : undefined;
	},
	format: (spot) => [spot],
};
