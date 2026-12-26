// The plugin on the page: the tool switches' Settings and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, PublicIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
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
			close: { label: messages.message("toolClose") },
		},
	});

	self.contribute(Translations, messages.translations);
});
