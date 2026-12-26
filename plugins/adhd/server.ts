// The plugin on the server: everyone's desk, which outlives the sessions its things came from.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveDesks } from "./src/desk.ts";

export default defineFacet((host) => {
	serveDesks(host);
});
