// The plugin on the page: Guide's own page with its tile on Home, the tour in its practice sessions, and the pane beside a setup.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { appView, MenuBookIcon, thingPage, workspacePage } from "@earendil-works/pi-roam/v1/web";
import { homePart } from "@earendil-works/pi-roam/v1/web/home";
import { composerPart, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { GuideApp, Home, Run, Stage } from "./contract.ts";
import { GuidePane } from "./contract.web.ts";
import { messages } from "./messages.ts";
import { guidePlugin } from "./plugin.ts";
import { GuideAppView } from "./src/app.tsx";
import { GuideTile } from "./src/home-tile.tsx";
import { openCommand } from "./src/open-command.ts";
import { GuideTab } from "./src/pane.tsx";
import { PaneOpener } from "./src/pane-opener.tsx";
import { guideRoute } from "./src/route.ts";
import { TourPart } from "./src/tour-card.tsx";

const title = messages.message("guide");

export default defineFacet((_host, self) => {
	appView(self, { id: GuideApp, title, icon: MenuBookIcon, component: GuideAppView, route: guideRoute });
	openCommand(self);
	homePart(self, { slot: "tile", part: guidePlugin.id("tile"), component: GuideTile });
	workspacePage(self, Home, { title, icon: MenuBookIcon });
	thingPage(self, Stage, { title: messages.message("scripted"), icon: MenuBookIcon, views: [] });
	thingPage(self, Run, { title, icon: MenuBookIcon, views: [] });

	self.contribute(SessionParts, [
		sidePart({ token: GuidePane, title, icon: MenuBookIcon, component: GuideTab, opens: "open" }),
	]);

	composerPart(self, { slot: "below", part: guidePlugin.id("opener"), component: PaneOpener });
	composerPart(self, { slot: "below", part: guidePlugin.id("tour"), component: TourPart });
	self.contribute(Translations, messages.translations);
});
