// The plugin on the page: the side chat's tab, its line in the main chat's message box, its commands, the row under its
// answers, the notes above the message box and in their tab, the Desk,
// Focus and quick capture.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, Components, componentOf, KeepIcon } from "@earendil-works/pi-roam/v1/web";
import {
	composerPart,
	entryRenderer,
	SessionParts,
	sidePart,
	AnswerFoot as TranscriptAnswerFoot,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { News } from "./contract.ts";
import { messages } from "./messages.ts";
import { adhdPlugin } from "./plugin.ts";
import { AnswerFoot } from "./src/answer-foot.tsx";
import { quickCapture } from "./src/capture.tsx";
import { SideCommands, sideCommands } from "./src/commands.tsx";
import { deskOverPage } from "./src/desk-row.tsx";
import { focusOverPage } from "./src/focus.tsx";
import { LaterButton, LaterStrip } from "./src/later.tsx";
import { NewsLine } from "./src/news.tsx";
import { NotesTab } from "./src/notes-pane.tsx";
import { NotesPane, SidePane, spotRoute } from "./src/pane-spot.ts";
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
		sidePart({
			token: NotesPane,
			title: messages.message("notes"),
			icon: KeepIcon,
			component: NotesTab,
		}),
	]);

	composerPart(self, { slot: "controls", part: adhdPlugin.id("later"), component: LaterButton });
	composerPart(self, { slot: "below", part: adhdPlugin.id("strip"), component: LaterStrip });
	composerPart(self, { slot: "below", part: adhdPlugin.id("line"), component: SideLine });
	self.contribute(Components, [componentOf(TranscriptAnswerFoot, AnswerFoot, { replaces: true })]);
	entryRenderer(self, News, NewsLine);
	sideCommands(self);
	deskOverPage(self);
	focusOverPage(self);
	quickCapture(self);
	self.contribute(Translations, messages.translations);
});
