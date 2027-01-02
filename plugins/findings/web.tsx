// The plugin on the page: the findings beside the chat, the repo's page, the card and the line that open them, and the
// ready-made requests.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { requestForm, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { RepoView, ReviewKind, ReviewView, ToChoose } from "./contract.ts";
import { messages } from "./messages.ts";
import { findingsPlugin } from "./plugin.ts";
import { REVIEW_READ } from "./src/acts.ts";
import { CommandSource } from "./src/commands.tsx";
import { findingsToolCards } from "./src/findings-card.tsx";
import { FindingsLine } from "./src/findings-line.tsx";
import { FindingsPane, PANE_READ } from "./src/findings-pane.tsx";
import { FlagIcon } from "./src/icons.tsx";
import { InboxForm, InboxTitle } from "./src/inbox-form.tsx";
import { RepoPage } from "./src/repo-page.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, ReviewKind, {
		title: messages.message("review"),
		icon: FlagIcon,
		views: [
			{
				id: ReviewView,
				title: messages.message("findings"),
				area: "main",
				component: FindingsPane,
				read: PANE_READ,
			},
			{
				id: RepoView,
				title: messages.message("leftOnPurpose"),
				area: "main",
				component: RepoPage,
				read: REVIEW_READ,
			},
		],
	});

	requestForm(self, ToChoose, InboxForm, { icon: FlagIcon, description: InboxTitle });

	composerPart(self, { slot: "below", part: findingsPlugin.id("line"), component: FindingsLine });

	composerPart(self, {
		slot: "suggestions",
		part: findingsPlugin.id("commands"),
		trigger: { character: "/", position: "start" },
		completes: { kind: "text", title: messages.message("findings"), source: CommandSource },
	});

	findingsToolCards(self);
	self.contribute(Translations, messages.translations);
});
