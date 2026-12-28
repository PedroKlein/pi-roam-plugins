import { contribute, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, Invite, PersonIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { SignInAnotherDevice } from "@earendil-works/pi-roam/v1/web/sign-in";
import { OidcMode, OidcSettings } from "./contract.ts";
import { messages } from "./messages.ts";
import { oidcPlugin } from "./plugin.ts";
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
