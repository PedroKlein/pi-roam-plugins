// The plugin on the page: the tree beside the chat, the ways that part under an answer, the line of a new branch, and
// the cards of what the plugin adds to a chat.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, command, componentOf } from "@earendil-works/pi-roam/v1/web";
import {
	AnswerFoot,
	composerPart,
	entryRenderer,
	SessionParts,
	sidePart,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { NoteEntry } from "./contract.ts";
import { TreeAnswerFoot, TreePane } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { treePlugin } from "./plugin.ts";
import { BranchFoot } from "./src/branch-foot.tsx";
import { BranchLine } from "./src/branch-line.tsx";
import { OpenTree } from "./src/commands.ts";
import { BranchIcon } from "./src/icons.tsx";
import { NoteCard } from "./src/note-card.tsx";
import { TreePaneView } from "./src/tree-pane.tsx";

export default defineFacet((_host, self) => {
	self.contribute(SessionParts, [
		sidePart({ token: TreePane, title: messages.message("tree"), icon: BranchIcon, component: TreePaneView }),
	]);

	self.contribute(Components, [
		componentOf(AnswerFoot, BranchFoot, { replaces: true }),
		componentOf(TreeAnswerFoot, BranchFoot),
	]);

	composerPart(self, { slot: "below", part: treePlugin.id("line"), component: BranchLine });
	entryRenderer(self, NoteEntry, NoteCard);
	command(self, OpenTree);
	self.contribute(Translations, messages.translations);
});
