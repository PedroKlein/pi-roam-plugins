// The plugin's names on the page: the Browser pane's token.
import { plugin } from "@earendil-works/pi-roam/v1/web";

const browserWeb = plugin("pedroklein.browser");

/** The Browser pane, a side entry of `SessionParts`: the session's browser, live. */
export const BrowserPane = browserWeb.sidePart<undefined>("pane");
