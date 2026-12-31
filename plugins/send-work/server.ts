// The plugin on the server: what people sent and where it went, and the sessions that delete themselves.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { FindsWith, KeptFor, Sessions } from "./contract.ts";
import { serveDesks } from "./src/desk.ts";
import { serveTemporary } from "./src/temporary.ts";

export default defineFacet((host, self) => {
	self.contribute(Preferences, [FindsWith, KeptFor]);
	serveSelections(host, [Sessions]);
	serveTemporary(host);
	serveDesks(host);
});
