// What Places tells other plugins on the server, copied from its `contract.server.ts`.
import { arr, method, obj, plugin, str, WorkspaceId } from "@earendil-works/pi-roam/v1";

/** What every profile and workstream is for, each repo with its folder on This device (`""`: not there). */
export const PlaceNotes = plugin("pedroklein.places").local("place-notes", {
	version: 1,
	params: {},
	members: {
		all: method(
			obj({}),
			arr(obj({ workspace: WorkspaceId, about: str(), repos: arr(obj({ identity: str(), path: str() })) })),
		),
	},
});
