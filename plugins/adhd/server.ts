// The plugin on the server: everyone's desk, focus and parked sessions, which outlive the sessions they came from.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { Focusing, Most, Pacing, Pausing, Sessions } from "./contract.ts";
import { serveDesks } from "./src/desk.ts";
import { serveParking } from "./src/parking.ts";

export default defineFacet((host, facet) => {
	facet.contribute(Preferences, [Focusing, Pacing, Pausing, Most]);
	serveSelections(host, [Sessions]);
	serveDesks(host);
	serveParking(host);
});
