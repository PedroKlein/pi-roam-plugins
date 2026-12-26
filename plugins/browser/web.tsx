// The plugin on the page: the Browser pane in a session's area, the tool switches' Settings and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, PublicIcon, plugin } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { BrowserPane as BrowserPaneView } from "./src/pane.tsx";

/** The Browser pane, a side entry of `SessionParts`: the session's browser, live (the worker's `open` shows it). */
const BrowserPane = plugin("pedroklein.browser").sidePart<undefined>("pane");

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({ token: BrowserPane, title: messages.message("pane"), icon: PublicIcon, component: BrowserPaneView }),
	]);

	switchesPage(self, ToolsKind, {
		makeRow: CheckRow,
		title: messages.message("tools"),
		icon: PublicIcon,
		switches: TOOL_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			open: { label: messages.message("toolOpen") },
			snapshot: { label: messages.message("toolSnapshot") },
			click: { label: messages.message("toolClick") },
			fill: { label: messages.message("toolFill") },
			press: { label: messages.message("toolPress") },
			wait: { label: messages.message("toolWait") },
			read: { label: messages.message("toolRead") },
			screenshot: { label: messages.message("toolScreenshot") },
			tab: { label: messages.message("toolTab") },
			dialog: { label: messages.message("toolDialog") },
			close: { label: messages.message("toolClose") },
		},
	});

	self.contribute(Translations, messages.translations);
});
