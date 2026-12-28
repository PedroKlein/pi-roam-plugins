// The plugin on the page: the pets on every page, the page about them, and the card of one an agent drew.
import { agentTool, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	AutoAwesomeIcon,
	type Command,
	command,
	pageHold,
	thingPage,
	useCommand,
} from "@earendil-works/pi-roam/v1/web";
import { modalRouteView, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { PreferenceViews } from "@earendil-works/pi-roam/v1/web/preferences";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { Hatchery } from "./contract.ts";
import { messages } from "./messages.ts";
import { petsPlugin } from "./plugin.ts";
import { CallOver, SendHome } from "./src/commands.ts";
import { HatchedCard } from "./src/hatched-card.tsx";
import { PetsHere } from "./src/pets-here.tsx";
import { PetsPage } from "./src/pets-page.tsx";
import { PetsModalRoute } from "./src/pets-route.ts";
import { SETTINGS } from "./src/settings.tsx";

const OpenPets: Command = {
	id: petsPlugin.id("open"),
	title: messages.message("openPets"),
	icon: AutoAwesomeIcon,
};

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(PreferenceViews, SETTINGS);
	pageHold(self, PetsHere);
	modalRouteView(self, { id: PetsModalRoute, component: PetsPage });
	command(self, OpenPets);
	command(self, CallOver);
	command(self, SendHome);
	pageHold(self, PetsCommand);
	thingPage(self, Hatchery, { title: messages.message("pets"), icon: AutoAwesomeIcon, views: [] });

	toolCard(self, agentTool(Hatchery.name, "show"), {
		describe: () => ({ kind: "tool", verb: messages.message("hatched") }),
		running: () => ({ kind: "tool", verb: messages.message("hatchingNow") }),
		standalone: true,
		item: HatchedCard,
	});
});

function PetsCommand(): null {
	useCommand(OpenPets, () => {
		openModalRoute(PetsModalRoute);
	});

	return null;
}
