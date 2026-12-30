// The plugin on the page: a deck's tab, its large view, the cards of the agent's calls, and who presents now.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { thingPage } from "@earendil-works/pi-roam/v1/web";
import { modalRouteView } from "@earendil-works/pi-roam/v1/web/kit";
import { thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { ArtifactKinds } from "./artifacts/web.tsx";
import { type DeckId, DeckKind, SlidesView } from "./contract.ts";
import { messages } from "./messages.ts";
import { presentationsPlugin } from "./plugin.ts";
import { AboutPart } from "./src/about-part.tsx";
import { BelowBox } from "./src/below-box.tsx";
import { DeckIcon } from "./src/icons.tsx";
import { LargePage, LargeView, largeRoute, openLarge } from "./src/large.tsx";
import { DECK_READ } from "./src/slide-frame.tsx";
import { SmallView } from "./src/small.tsx";
import { deckToolCards } from "./src/tool-cards.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, DeckKind, {
		title: messages.message("deck"),
		icon: DeckIcon,
		views: [
			{
				id: SlidesView,
				title: messages.message("deck"),
				area: "main",
				component: SmallView,
				read: DECK_READ,
				keepMounted: true,
			},
		],
	});

	modalRouteView(self, { id: LargeView, component: LargePage, route: largeRoute });
	thingMention(self, DeckKind, { title: messages.message("deck"), icon: DeckIcon });

	self.contribute(ArtifactKinds, {
		kind: DeckKind.name,
		open: (workspace, artifact) => {
			openLarge(workspace, artifact as DeckId);
		},
		About: AboutPart,
	});

	composerPart(self, { slot: "below", part: presentationsPlugin.id("below-box"), component: BelowBox });
	deckToolCards(self);
	self.contribute(Translations, messages.translations);
});
