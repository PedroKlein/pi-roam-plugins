// The gateway on the page: its look, its own page, its Settings part and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LanIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { GatewayKind, GatewayView } from "./contract.ts";
import { messages } from "./messages.ts";
import { GatewayPage, PAGE_READ } from "./src/page.tsx";
import { GatewaySettings, SETTINGS_READ } from "./src/settings.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, GatewayKind, {
		title: messages.message("gateway"),
		icon: LanIcon,
		views: [
			{
				id: GatewayView,
				title: messages.message("overview"),
				area: "main",
				component: GatewayPage,
				read: PAGE_READ,
			},
		],
		configuration: true,
		settings: { component: GatewaySettings, read: SETTINGS_READ },
	});

	self.contribute(Translations, messages.translations);
});
