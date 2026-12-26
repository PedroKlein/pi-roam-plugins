// The gateway on the page: its look, its board, its Settings part and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LanIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { BoardView, GatewayKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { BOARD_READ, GatewayBoard } from "./src/board.tsx";
import { GatewaySettings, SETTINGS_READ } from "./src/settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, GatewayKind, {
		title: messages.message("gateway"),
		icon: LanIcon,
		views: [
			{ id: BoardView, title: messages.message("board"), area: "main", component: GatewayBoard, read: BOARD_READ },
		],
		configuration: true,
		settings: { component: GatewaySettings, read: SETTINGS_READ },
	});

	self.contribute(Translations, messages.translations);
});
