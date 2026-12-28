// The plugin on the server: everyone's pets, what agents drew, and whose pets are in a session.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { PREFERENCES, Sessions } from "./contract.ts";
import { serveMeetings } from "./src/meetings.ts";
import { servePets } from "./src/pets.ts";

export default defineFacet((host, facet) => {
	facet.contribute(Preferences, [...PREFERENCES]);
	serveSelections(host, [Sessions]);
	servePets(host);
	serveMeetings(host);
});
