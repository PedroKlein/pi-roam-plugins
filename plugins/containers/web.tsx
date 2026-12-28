// The plugin on the page: the form that says how containers are made, and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { LayersIcon, thingPage } from "@earendil-works/pi-roam/v1/web";
import { Container, Containers } from "./contract.ts";
import { messages } from "./messages.ts";
import { ContainersSettings, MakeContainers, READ } from "./src/form.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, Containers, {
		title: messages.message("containers"),
		icon: LayersIcon,
		views: [],
		configuration: true,
		make: { component: MakeContainers },
		settings: { component: ContainersSettings, read: READ },
	});

	thingPage(self, Container, {
		title: messages.message("container"),
		icon: LayersIcon,
		views: [],
		configuration: true,
	});

	self.contribute(Translations, messages.translations);
});
