// The containers that are there, by their machine: what a connection to one needs, and its removal.
import { type FacetHost, keyed, method, obj, type PiRoamPrincipal, str } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { Box, type ContainerId } from "../contract.ts";
import { containersPlugin } from "../plugin.ts";
import { deviceOf } from "./device.ts";
import { ran } from "./shell.ts";

const Id = str<ContainerId>();

const NOWHERE = { machine: "none", folder: "/" } as unknown as Location;

const Kept = containersPlugin.document("boxes", {
	schema: Box,
	version: 1,
	keyed: true,
	persist: true,
	initial: () => ({ name: "", inside: [], remove: [], from: NOWHERE, branch: "" }),
	checkpointWhen: () => true,
});

/** Holds them. */
export const Boxes = containersPlugin.local("boxes", {
	version: 1,
	params: {},
	members: {
		all: keyed(Box),
		put: method(obj({ container: Id, box: Box })),
		/** The container itself, then what is known of it. */
		remove: method(obj({ container: Id })),
	},
});

/** Serves them. */
export function serveBoxes(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Boxes, (_params, self) => {
		const all = self.document(Kept);
		const machines = self.registry(MachineConnections);

		return {
			all,
			put: async ({ container, box }, ctx) => {
				await all.change(container, (draft) => Object.assign(draft, box), ctx);

				return null;
			},
			remove: async ({ container }, ctx) => {
				const command = (await all.get(container, ctx))?.remove ?? [];

				if (command.length > 0) {
					await ran(await deviceOf(machines.value, ctx), command, ctx);
				}

				await all.retire(container, ctx);

				return null;
			},
		};
	});
}
