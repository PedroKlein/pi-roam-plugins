// The plugin on the page: the repos' page, the lines of the agents' calls, and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { thingPage } from "@earendil-works/pi-roam/v1/web";
import { ReadsKind, ReadsView } from "./contract.ts";
import { messages } from "./messages.ts";
import { RepoIcon } from "./src/icons.tsx";
import { READS_READ, ReadsScreen } from "./src/reads-screen.tsx";
import { reposToolCards } from "./src/tool-cards.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, ReadsKind, {
		title: messages.message("repos"),
		icon: RepoIcon,
		views: [
			{ id: ReadsView, title: messages.message("repos"), area: "main", component: ReadsScreen, read: READS_READ },
		],
	});

	reposToolCards(self);
	self.contribute(Translations, messages.translations);
});
