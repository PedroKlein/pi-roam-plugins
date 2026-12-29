// The plugin on the page: the Browser pane in a session's area, the tool switches' Settings, the owners' browser app and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, PiSettings, PublicIcon, requestForm } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { entryRenderer, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { CopySignIns, HandedBackEntry, HandOff, SWITCHES, ToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { browserPlugin } from "./plugin.ts";
import { BrowserAppRow } from "./src/app-row.tsx";
import { HandedBackCard, HandOffForm, HandOffTitle } from "./src/hand-off.tsx";
import { BrowserPane as BrowserPaneView } from "./src/pane.tsx";
import { BrowserPane, paneRoute } from "./src/pane-part.ts";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: BrowserPane,
			title: messages.message("pane"),
			icon: PublicIcon,
			component: BrowserPaneView,
			route: paneRoute,
		}),
	]);

	requestForm(self, HandOff, HandOffForm, { icon: PublicIcon, description: HandOffTitle });
	requestForm(self, CopySignIns);
	entryRenderer(self, HandedBackEntry, HandedBackCard);

	switchesPage(self, ToolsKind, {
		makeRow: CheckRow,
		title: messages.message("tools"),
		icon: PublicIcon,
		switches: SWITCHES,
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
			handoff: { label: messages.message("toolHandoff") },
			hover: { label: messages.message("toolHover") },
			select: { label: messages.message("toolSelect") },
			scroll: { label: messages.message("toolScroll") },
			upload: { label: messages.message("toolUpload") },
			logs: { label: messages.message("toolLogs") },
			requests: { label: messages.message("toolRequests") },
			close: { label: messages.message("toolClose") },
			signins: { label: messages.message("toolSignins") },
			signout: { label: messages.message("signOut"), line: messages.message("signOutLine") },
			viewers: { label: messages.message("showViewers"), line: messages.message("showViewersLine") },
		},
	});

	self.contribute(PiSettings, [
		{ slot: "this-pi", part: browserPlugin.id("app"), order: 30, component: BrowserAppRow },
	]);

	self.contribute(Translations, messages.translations);
});
