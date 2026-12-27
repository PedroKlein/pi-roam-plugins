// The Sources pane as a side entry of a session, and what opens it.

import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";

/** The pane, open at the source with that number. */
export const SourcesPart = plugin("pedroklein.web").sidePart<number | undefined>("sources");

export const sourcesRoute: RouteShape<number | undefined> = {
	parse: ([number, ...inner]) => {
		if (number === undefined) {
			return { value: undefined, inner };
		}

		return /^[1-9]\d{0,5}$/.test(number) ? { value: Number(number), inner } : undefined;
	},
	format: (number) => (number === undefined ? [] : [String(number)]),
};

/** The Browser plugin's pane; nothing opens where that plugin isn't installed. */
export const BrowserPart = plugin("pedroklein.browser").sidePart<ConversationKey | undefined>("pane");
