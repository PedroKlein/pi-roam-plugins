// The plugin on the page: an explainer's tab, its large view, and the cards of the agent's calls.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { thingPage } from "@earendil-works/pi-roam/v1/web";
import { modalRouteView } from "@earendil-works/pi-roam/v1/web/kit";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { ArtifactKinds } from "./artifacts/web.tsx";
import { type ExplainerId, ExplainerKind, PagesView } from "./contract.ts";
import { messages } from "./messages.ts";
import { explainersPlugin } from "./plugin.ts";
import { AboutPart } from "./src/about-part.tsx";
import { BelowBox } from "./src/below-box.tsx";
import { ExplainerIcon } from "./src/icons.tsx";
import { LargePage, LargeView, largeRoute, openLarge, SmallView } from "./src/large.tsx";
import { EXPLAINER_READ } from "./src/piece-frame.tsx";
import { explainerToolCards } from "./src/tool-cards.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, ExplainerKind, {
		title: messages.message("explainer"),
		icon: ExplainerIcon,
		views: [
			{
				id: PagesView,
				title: messages.message("explainer"),
				area: "main",
				component: SmallView,
				read: EXPLAINER_READ,
				keepMounted: true,
			},
		],
	});

	modalRouteView(self, { id: LargeView, component: LargePage, route: largeRoute });
	thingMention(self, ExplainerKind, { title: messages.message("explainer"), icon: ExplainerIcon });

	self.contribute(ArtifactKinds, {
		kind: ExplainerKind.name,
		open: (workspace, artifact) => {
			openLarge(workspace, artifact as ExplainerId);
		},
		About: AboutPart,
	});

	composerPart(self, { slot: "below", part: explainersPlugin.id("below-box"), component: BelowBox });
	explainerToolCards(self);
	self.contribute(Translations, messages.translations);
});
