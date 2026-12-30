// What Places tells other plugins on the server, copied from its `contract.server.ts`.
import { arr, method, obj, plugin, SessionId, str } from "@earendil-works/pi-roam/v1";

/** The repos that sessions work on, as `host/owner/repo`. */
export const WorkstreamRepos = plugin("pedroklein.places").local("workstream-repos", {
	version: 1,
	params: {},
	members: {
		of: method(obj({ session: SessionId }), arr(str())),
		all: method(obj({}), arr(str())),
	},
});
