// What the server keeps: whose place is whose, and the practice folder of each demo.
import {
	arr,
	type FacetHost,
	method,
	nul,
	obj,
	PersonId,
	type PiRoamPrincipal,
	query,
	str,
	ThingId,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { guidePlugin } from "../plugin.ts";

const Homes = guidePlugin.table("homes", {
	version: 1,
	columns: { workspace: WorkspaceId, person: PersonId },
	key: ["person"],
});

const Folders = guidePlugin.table("folders", {
	version: 1,
	columns: { run: ThingId, folder: str() },
	key: ["run"],
});

export const Store = guidePlugin.local("store", {
	version: 1,
	params: {},
	members: {
		homeOf: method(obj({ person: PersonId }), union([WorkspaceId, nul()])),
		homes: method(obj({}), arr(WorkspaceId)),
		putHome: method(obj({ person: PersonId, workspace: WorkspaceId })),
		folderOf: method(obj({ run: ThingId }), union([str(), nul()])),
		putFolder: method(obj({ run: ThingId, folder: str() })),
		dropFolder: method(obj({ run: ThingId })),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const homes = self.table(Homes);
		const folders = self.table(Folders);

		return {
			homeOf: async ({ person }, ctx) =>
				self.tx(async (tx) => (await tx.get(homes, { person }))?.workspace ?? null, ctx),
			homes: async (_args, ctx) =>
				self.tx(async (tx) => {
					const places: WorkspaceId[] = [];

					for await (const { workspace } of tx.rows(homes, query(Homes))) {
						places.push(workspace);
					}

					return places;
				}, ctx),
			putHome: async (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(homes, row);

					return Promise.resolve(null);
				}, ctx),
			folderOf: async ({ run }, ctx) => self.tx(async (tx) => (await tx.get(folders, { run }))?.folder ?? null, ctx),
			putFolder: async (row, ctx) =>
				self.tx(async (tx) => {
					tx.put(folders, row);

					return Promise.resolve(null);
				}, ctx),
			dropFolder: async ({ run }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(folders, { run });

					return Promise.resolve(null);
				}, ctx),
		};
	});
}
