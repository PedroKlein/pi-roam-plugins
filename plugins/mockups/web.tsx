// The plugin on the page: a mockup's tab, its large view, the cards of the agent's calls, and what waits in the
// message box.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { thingPage } from "@earendil-works/pi-roam/v1/web";
import { modalRouteView } from "@earendil-works/pi-roam/v1/web/kit";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { ArtifactKinds } from "./artifacts/web.tsx";
import { CanvasView, type MockupId, MockupKind, SystemKind, SystemView } from "./contract.ts";
import { messages } from "./messages.ts";
import { mockupsPlugin } from "./plugin.ts";
import { AboutPart } from "./src/about-part.tsx";
import { MockupIcon, SystemIcon } from "./src/icons.tsx";
import { LargePage, LargeView, largeRoute, openLarge } from "./src/large.tsx";
import { MOCKUP_READ } from "./src/screen-frame.tsx";
import { SmallView } from "./src/small.tsx";
import { SystemTab } from "./src/system-page.tsx";
import { mockupToolCards } from "./src/tool-cards.tsx";
import { Waiting } from "./src/waiting.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, MockupKind, {
		title: messages.message("mockup"),
		icon: MockupIcon,
		views: [
			{
				id: CanvasView,
				title: messages.message("mockup"),
				area: "main",
				component: SmallView,
				read: MOCKUP_READ,
				keepMounted: true,
			},
		],
	});

	thingPage(self, SystemKind, {
		title: messages.message("system"),
		icon: SystemIcon,
		views: [
			{
				id: SystemView,
				title: messages.message("system"),
				area: "main",
				component: SystemTab,
				read: ["name", "system"] as const,
			},
		],
	});

	modalRouteView(self, { id: LargeView, component: LargePage, route: largeRoute });
	thingMention(self, MockupKind, { title: messages.message("mockup"), icon: MockupIcon });
	thingMention(self, SystemKind, { title: messages.message("system"), icon: SystemIcon });

	self.contribute(ArtifactKinds, {
		kind: MockupKind.name,
		open: (workspace, artifact) => {
			openLarge(workspace, artifact as MockupId);
		},
		About: AboutPart,
	});

	composerPart(self, { slot: "below", part: mockupsPlugin.id("waiting"), component: Waiting });
	mockupToolCards(self);
	self.contribute(Translations, messages.translations);
});
