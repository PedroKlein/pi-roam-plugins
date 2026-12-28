// The plugin on the page: a sandbox's form and settings, and the pane of a session's own.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ComputerIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Box, Runners, Sandbox } from "./contract.ts";
import { messages } from "./messages.ts";
import { sandboxesPlugin } from "./plugin.ts";
import { BoxIcon } from "./src/box-icon.tsx";
import { BoxButton, BoxPane, BoxTab } from "./src/box-pane.tsx";
import { MakeSandbox, READ, SandboxSettings } from "./src/form.tsx";
import { RUNNERS_READ, RunnersSettings } from "./src/runners-page.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, Sandbox, {
		title: messages.message("sandbox"),
		icon: BoxIcon,
		views: [],
		configuration: true,
		make: { component: MakeSandbox },
		settings: { component: SandboxSettings, read: READ },
	});

	thingPage(self, Runners, {
		title: messages.message("runners"),
		icon: ComputerIcon,
		views: [],
		configuration: true,
		settings: { component: RunnersSettings, read: RUNNERS_READ },
	});

	thingPage(self, Box, { title: messages.message("box"), icon: BoxIcon, views: [] });

	self.contribute(SessionParts, [
		sidePart({
			token: BoxPane,
			title: messages.message("sandbox"),
			icon: BoxIcon,
			component: BoxTab,
			opens: "open",
		}),
	]);

	composerPart(self, { slot: "below", part: sandboxesPlugin.id("open-box"), component: BoxButton });
	self.contribute(Translations, messages.translations);
});
