import { checkValue } from "@earendil-works/pi-roam/v1";
import { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { plugin, type RouteShape } from "@earendil-works/pi-roam/v1/web";

/**
 * The Browser pane, a side entry of `SessionParts`: a conversation's browser, live (the worker's `open` shows it);
 * without one, the browser of the conversation the area shows.
 */
export const BrowserPane = plugin("pedroklein.browser").sidePart<ConversationKey | undefined>("pane");

/** The pane's piece of the address: its conversation, or nothing. */
export const paneRoute: RouteShape<ConversationKey | undefined> = {
	parse: ([conversation, ...inner]) => {
		if (conversation === undefined) {
			return { value: undefined, inner };
		}

		return isConversation(conversation) ? { value: conversation, inner } : undefined;
	},
	format: (conversation) => (conversation === undefined ? [] : [conversation]),
};

function isConversation(segment: string): segment is ConversationKey {
	return checkValue(ConversationKey, segment) === undefined;
}
