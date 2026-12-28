import { tmpdir } from "node:os";
import { defineFacet, type FolderPath } from "@earendil-works/pi-roam/v1";
import { plainFetch } from "@earendil-works/pi-roam/v1/environments";
import { NodeExecutionEnv, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineHosts, machineStatus } from "@earendil-works/pi-roam/v1/server/environments";
import { Box } from "./contract.ts";

export default defineFacet((host, facet) => {
	thingServer(host, Box, { implement: ({ thing, self }) => ({ status: machineStatus(self, thing) }) });

	facet.contribute(MachineHosts, {
		kind: Box.name,
		connect: async () =>
			Promise.resolve({
				host: {
					env: new NodeExecutionEnv({ cwd: tmpdir() }),
					home: tmpdir() as FolderPath,
					hidden: [],
					platform: "posix",
					uploads: tmpdir(),
					fetch: plainFetch,
				},
				close: () => undefined,
			}),
	});
});
