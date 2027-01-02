// The board beside the chat, and the line under the message box.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LayersIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { BoardKind, BoardView } from "./contract.ts";
import { messages } from "./messages.ts";
import { deploysPlugin } from "./plugin.ts";
import { Board } from "./src/board.tsx";
import { WaitingLine } from "./src/waiting-line.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, BoardKind, {
		title: messages.message("deploys"),
		icon: LayersIcon,
		views: [
			{
				id: BoardView,
				title: messages.message("deploys"),
				area: "main",
				component: Board,
				read: ["deploys"],
			},
		],
	});

	composerPart(self, { slot: "below", part: deploysPlugin.id("waiting"), component: WaitingLine });
	self.contribute(Translations, messages.translations);
});
