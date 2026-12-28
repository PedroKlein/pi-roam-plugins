import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { type ContainerPart, ContainerParts } from "../../plugins/sandboxes/contract.server.ts";
import { containerPartsPlugin } from "./plugin.ts";

declare global {
	/** What this plugin adds, from the test that loads it. */
	var containerParts: readonly ContainerPart[] | undefined;
}

export default defineFacet((host) => {
	for (const [n, part] of (globalThis.containerParts ?? []).entries()) {
		contribute(host, containerPartsPlugin.id(`part-${String(n)}`), (self) => {
			self.contribute(ContainerParts, part);
		});
	}
});
