// The plugin on the server: what GitHub says of the owner's pull requests, and what is done about them.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { servePulls } from "./src/store.ts";

export default defineFacet((host) => {
	servePulls(host);
});
