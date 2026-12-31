// The plugin on the page: the page to send work from, and the way to it.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { workspacePage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { SendView, Temporary } from "./contract.ts";
import { messages } from "./messages.ts";
import { sendWorkPlugin } from "./plugin.ts";
import { HourglassIcon } from "./src/icons.tsx";
import { SendPage } from "./src/page.tsx";
import { RailRow } from "./src/rail-row.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);

	workspacePage(self, Temporary, {
		title: messages.message("temporary"),
		icon: HourglassIcon,
		views: [{ id: SendView, title: messages.message("sendWork"), component: SendPage }],
	});

	self.contribute(CodingRailSections, [
		{ slot: "header", part: sendWorkPlugin.id("row"), order: 1, component: RailRow },
	]);
});
