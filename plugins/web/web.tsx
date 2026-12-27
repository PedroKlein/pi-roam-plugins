// Web on the page: the Sources pane, the numbers in answers, the cards of the agents' calls and questions, and Settings.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { MenuBookIcon, PublicIcon, requestForm, SearchIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart, entryRenderer, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { PageRequest, SettledEntry, StoppedRequest, WebKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { webPlugin } from "./plugin.ts";
import { Citations } from "./src/citations.tsx";
import { PageForm, PageTitle, SettledCard, StoppedForm, StoppedTitle } from "./src/forms.tsx";
import { SourcesPart, sourcesRoute } from "./src/panes.ts";
import { SETTINGS_READ, WebMake, WebSettings } from "./src/settings-page.tsx";
import { SourcesPane } from "./src/sources-pane.tsx";
import { webToolCards } from "./src/tool-cards.tsx";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: SourcesPart,
			title: messages.message("sources"),
			icon: MenuBookIcon,
			component: SourcesPane,
			route: sourcesRoute,
		}),
	]);

	composerPart(self, { slot: "below", part: webPlugin.id("citations"), component: Citations });
	webToolCards(self);

	requestForm(self, PageRequest, PageForm, { icon: PublicIcon, description: PageTitle });
	requestForm(self, StoppedRequest, StoppedForm, { icon: SearchIcon, description: StoppedTitle });
	entryRenderer(self, SettledEntry, SettledCard);

	thingPage(self, WebKind, {
		title: messages.message("web"),
		icon: PublicIcon,
		views: [],
		configuration: true,
		make: { component: WebMake },
		settings: { component: WebSettings, read: SETTINGS_READ },
		hiddenLine: messages.message("hidden"),
	});

	self.contribute(Translations, messages.translations);
});
