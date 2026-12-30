// The plugin on the server: what is said about artifacts, and who is here.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveRequestTypes } from "@earendil-works/pi-roam/v1/server";
import { Asked } from "./contract.ts";
import { serveTalk } from "./src/talk.ts";
import { serveTalkStore } from "./src/talk-store.ts";

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [Asked]);
	serveTalkStore(host);
	serveTalk(host);
});
