import { defineFacet } from "@earendil-works/pi-roam/v1";
import { NodeExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { MachineEnvs } from "@earendil-works/pi-roam/v1/worker/environments";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Box } from "./contract.ts";

const unused = async (): Promise<never> => Promise.reject(new Error("no test uses it"));

export default defineFacet((_host, facet) => {
	thingHarness(facet, Box);

	facet.contribute(MachineEnvs, [
		{
			kind: Box.name,
			env: async (_machine, _workspace, { folder }) => Promise.resolve(new NodeExecutionEnv({ cwd: folder })),
			process: unused,
			fetch: unused,
			uploads: unused,
		},
	]);
});
