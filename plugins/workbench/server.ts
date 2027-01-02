// The plugin on the server: a bench for each plugin that a session works on, which runs it in a test Pi on this device.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveBenches } from "./src/bench.ts";
import { serveStore } from "./src/store.ts";

export default defineFacet((host) => {
	serveStore(host);
	serveBenches(host);
});
