// The plugin on the page: the side chat's tab, its line in the main chat's message box, its commands, and the row under
// its answers.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import {
	composerPart,
	entryRenderer,
	SessionParts,
	sidePart,
	AnswerFoot as TranscriptAnswerFoot,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { News } from "./contract.ts";
import { messages } from "./messages.ts";
import { sidePlugin } from "./plugin.ts";
import { AnswerFoot } from "./src/answer-foot.tsx";
import { SideCommands, sideCommands } from "./src/commands.tsx";
import { NewsLine } from "./src/news.tsx";
import { SidePane, spotRoute } from "./src/pane-spot.ts";
import { SideLine } from "./src/side-line.tsx";
import { SideChatPane } from "./src/side-pane.tsx";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({
			token: SidePane,
			title: messages.message("sideChat"),
			icon: ChatBubbleIcon,
			component: SideChatPane,
			commands: SideCommands,
			route: spotRoute,
		}),
	]);

	composerPart(self, { slot: "below", part: sidePlugin.id("line"), component: SideLine });
	self.contribute(Components, [componentOf(TranscriptAnswerFoot, AnswerFoot, { replaces: true })]);
	entryRenderer(self, News, NewsLine);
	sideCommands(self);
	self.contribute(Translations, messages.translations);
});
