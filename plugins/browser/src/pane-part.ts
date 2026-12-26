import { plugin } from "@earendil-works/pi-roam/v1/web";

/** The Browser pane, a side entry of `SessionParts`: the session's browser, live (the worker's `open` shows it). */
export const BrowserPane = plugin("pedroklein.browser").sidePart<undefined>("pane");
