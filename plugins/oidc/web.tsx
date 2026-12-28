import { contribute, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, Invite, PersonIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { SignInAnotherDevice } from "@earendil-works/pi-roam/v1/web/sign-in";
import { ShareParts } from "@earendil-works/pi-roam/v1/web/things";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { OidcMode, OidcSettings } from "./contract.ts";
import { messages } from "./messages.ts";
import { oidcPlugin } from "./plugin.ts";
import { DeviceAtRisk, DeviceLost } from "./src/device-notes.tsx";
import { NoDeviceLinks, NoInvites } from "./src/no-links.tsx";
import { OidcSettingsPart } from "./src/settings.tsx";

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);

	thingPage(self, OidcSettings, {
		title: messages.message("title"),
		icon: PersonIcon,
		views: [],
		configuration: true,
		settings: { component: OidcSettingsPart, read: ["setup"] },
	});

	composerPart(self, { slot: "below", part: oidcPlugin.id("device-lost"), component: DeviceLost });

	self.contribute(ShareParts, [
		{ slot: "share", part: oidcPlugin.id("device-at-risk"), order: 30, component: DeviceAtRisk },
	]);

	contribute(host, oidcPlugin.id("no-links"), (part) => {
		const replaced = [
			componentOf(Invite, NoInvites, { replaces: true }),
			componentOf(SignInAnotherDevice, NoDeviceLinks, { replaces: true }),
		];

		const shown = part.writable<typeof replaced>([]);

		part.on(part.get(OidcMode, {}).active, ({ value }) => {
			shown.set(value ? replaced : []);
		});

		part.contribute(Components, shown);
	});
});
