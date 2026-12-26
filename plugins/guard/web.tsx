// Guard on the page: the question about a paused command, what the session may do unasked, and the rules in Settings.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { requestForm, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Approvals, GuardKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { guardPlugin } from "./plugin.ts";
import { GuardForm } from "./src/guard-form.tsx";
import { PassesChip } from "./src/passes-chip.tsx";
import { GuardMake, GuardSettingsPart, SETTINGS_READ } from "./src/settings.tsx";
import { ShieldIcon } from "./src/shield-icon.tsx";

export default defineFacet((_host, self) => {
	for (const type of Object.values(Approvals)) {
		requestForm(self, type, GuardForm, { icon: ShieldIcon });
	}

	composerPart(self, { slot: "below", part: guardPlugin.id("passes"), component: PassesChip });

	thingPage(self, GuardKind, {
		title: messages.message("title"),
		icon: ShieldIcon,
		views: [],
		configuration: true,
		make: { component: GuardMake },
		settings: { component: GuardSettingsPart, read: SETTINGS_READ },
		hiddenLine: messages.message("hidden"),
	});

	self.contribute(Translations, messages.translations);
});
