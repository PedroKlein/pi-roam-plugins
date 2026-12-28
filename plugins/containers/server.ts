// The plugin on the server: what gives each run its container, and the containers as machines.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveBoxes } from "./src/boxes.ts";
import { serveContainer } from "./src/container.ts";
import { serveContainers } from "./src/containers.ts";

export default defineFacet((host) => {
	serveBoxes(host);
	serveContainer(host);
	serveContainers(host);
});
