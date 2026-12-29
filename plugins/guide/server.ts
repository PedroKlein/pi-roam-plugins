// The plugin on the server: which plugins are here, the demo's scripted agent, and the sessions Guide starts.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { ModelDefinitions } from "@earendil-works/pi-roam/v1/server/providers";
import { SCRIPTED, Stage } from "./contract.ts";
import { serveBench, serveShelf } from "./src/shelf.ts";
import { serveStage } from "./src/stage.ts";
import { serveStore } from "./src/store.ts";

export default defineFacet((host, self) => {
	serveStore(host);
	serveShelf(host);
	serveBench(host);
	serveStage(host);

	self.contribute(ModelDefinitions, [
		{
			kind: Stage.name,
			definition: async (_thing, model) => Promise.resolve(model === SCRIPTED.id ? SCRIPTED : undefined),
		},
	]);
});
