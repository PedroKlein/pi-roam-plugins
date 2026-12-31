// The plugin on the page: the window over the session, the terminals beside the chat, the list to open from, the apps
// and their keys, and the cards of what Pi waits for.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { TerminalIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { modalRouteView } from "@earendil-works/pi-roam/v1/web/kit";
import { composerPart, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { AppsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { terminalPlugin } from "./plugin.ts";
import { appCommands } from "./src/app-commands.tsx";
import { AppsPage } from "./src/apps-page.tsx";
import { AppsSettings, SETTINGS_READ } from "./src/apps-settings.tsx";
import { terminalCards } from "./src/cards.tsx";
import { InChat, OpenButton } from "./src/in-chat.tsx";
import { OpenList } from "./src/open-list.tsx";
import {
	AppsRoute,
	OpenRoute,
	openRoute,
	sessionRoute,
	sideRoute,
	TerminalsSide,
	WindowRoute,
	windowRoute,
} from "./src/routes.ts";
import { SessionCommands } from "./src/session-commands.tsx";
import { SidePane } from "./src/side-pane.tsx";
import { TerminalWindow } from "./src/window.tsx";

export default defineFacet((host, self) => {
	modalRouteView(self, { id: WindowRoute, component: TerminalWindow, route: windowRoute });
	modalRouteView(self, { id: OpenRoute, component: OpenList, route: openRoute });
	modalRouteView(self, { id: AppsRoute, component: AppsPage, route: sessionRoute });

	self.contribute(SessionParts, [
		sidePart({
			token: TerminalsSide,
			title: messages.message("terminals"),
			icon: TerminalIcon,
			component: SidePane,
			commands: SessionCommands,
			opens: "open",
			route: sideRoute,
		}),
	]);

	composerPart(self, { slot: "footer", part: terminalPlugin.id("open"), component: OpenButton });
	composerPart(self, { slot: "below", part: terminalPlugin.id("in-chat"), component: InChat });
	appCommands(host, self);
	terminalCards(self);

	thingPage(self, AppsKind, {
		title: messages.message("apps"),
		icon: TerminalIcon,
		views: [],
		configuration: true,
		settings: { component: AppsSettings, read: SETTINGS_READ },
		hiddenLine: messages.message("hidden"),
	});

	self.contribute(Translations, messages.translations);
});
