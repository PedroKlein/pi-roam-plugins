// The plugin on the page: the parts that artifacts are built from, and what of their comments shows elsewhere.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, requestForm, thingPage } from "@earendil-works/pi-roam/v1/web";
import { mentionType, thingMention } from "@earendil-works/pi-roam/v1/web/mentions";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Asked, SystemKind, SystemView } from "./contract.ts";
import { messages } from "./messages.ts";
import { CommentsMention } from "./share/contract.ts";
import { DRAWING } from "./share/drawing.tsx";
import { artifactsPlugin } from "./share/plugin.ts";
import { ArtifactKinds, PARTS } from "./share/web.tsx";
import { Following, Tabs, Tools } from "./src/around.tsx";
import { AskedForm } from "./src/asked-form.tsx";
import { Card, OpenOnce } from "./src/card.tsx";
import { Comment, NewComment, Pin, Ring } from "./src/comment.tsx";
import { Frame } from "./src/frame.tsx";
import { CommentIcon, SystemIcon } from "./src/icons.tsx";
import { Large, Small, Window } from "./src/large.tsx";
import { Cursors, Face } from "./src/people.tsx";
import { ArtifactRoom } from "./src/room.tsx";
import { LookPage, OtherScheme, SystemTab } from "./src/system-page.tsx";
import { systemToolCards } from "./src/tool-cards.tsx";
import { Waiting } from "./src/waiting.tsx";

export default defineFacet((host, self) => {
	host.serve(ArtifactKinds, { compose: (table) => table.map(({ value }) => value) });

	self.contribute(Components, [
		componentOf(PARTS.window, Window),
		componentOf(PARTS.room, ArtifactRoom),
		componentOf(PARTS.large, Large),
		componentOf(PARTS.small, Small),
		componentOf(PARTS.tabs, Tabs),
		componentOf(PARTS.tools, Tools),
		componentOf(PARTS.following, Following),
		componentOf(PARTS.pin, Pin),
		componentOf(PARTS.ring, Ring),
		componentOf(PARTS.comment, Comment),
		componentOf(PARTS.newComment, NewComment),
		componentOf(PARTS.face, Face),
		componentOf(PARTS.cursors, Cursors),
		componentOf(PARTS.card, Card),
		componentOf(PARTS.openOnce, OpenOnce),
		componentOf(DRAWING.frame, Frame),
		componentOf(DRAWING.lookPage, LookPage),
		componentOf(DRAWING.otherScheme, OtherScheme),
	]);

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

	thingMention(self, SystemKind, { title: messages.message("system"), icon: SystemIcon });
	systemToolCards(self);

	mentionType(self, CommentsMention, {
		title: messages.message("commentsTab"),
		icon: CommentIcon,
		open: ({ workspace, artifact }) => ({ kind: "target", target: { kind: "thing", workspace, thing: artifact } }),
	});

	requestForm(self, Asked, AskedForm, { icon: CommentIcon, keepDraft: true });
	composerPart(self, { slot: "below", part: artifactsPlugin.id("waiting"), component: Waiting });
	self.contribute(Translations, messages.translations);
});
