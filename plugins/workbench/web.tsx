// The plugin on the page: the Workbench beside the chat, its two large pages, and a card for each run.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { thingPage } from "@earendil-works/pi-roam/v1/web";
import { BenchKind, BenchView, PluginsView, TestPiView } from "./contract.ts";
import { messages } from "./messages.ts";
import { BENCH_READ } from "./src/acts.ts";
import { workbenchCards } from "./src/cards.tsx";
import { BenchIcon } from "./src/icons.tsx";
import { TestPiPage, WorkbenchPane } from "./src/pane.tsx";
import { PluginsPage } from "./src/plugins-page.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, BenchKind, {
		title: messages.message("workbench"),
		icon: BenchIcon,
		views: [
			{
				id: BenchView,
				title: messages.message("workbench"),
				area: "main",
				component: WorkbenchPane,
				read: BENCH_READ,
			},
			{
				id: TestPiView,
				title: messages.message("testPi"),
				area: "main",
				component: TestPiPage,
				read: BENCH_READ,
			},
			{
				id: PluginsView,
				title: messages.message("allPlugins"),
				area: "main",
				component: PluginsPage,
				read: BENCH_READ,
			},
		],
	});

	workbenchCards(self);
	self.contribute(Translations, messages.translations);
});
