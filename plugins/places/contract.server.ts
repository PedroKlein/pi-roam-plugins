// What other plugins' server code gives Places and reads from it.
import {
	arr,
	type Ctx,
	method,
	obj,
	type PiRoamPrincipal,
	SessionId,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { RemoteRepo } from "./contract.ts";
import { placesPlugin } from "./plugin.ts";

/** Repos a plugin offers to add to a workstream, under a name of its own. */
export interface RepoSource {
	readonly name: string;
	/**
	 * Those that match `query`, at least two characters. `ctx.principal` is who searches, an Editor of the workstream or
	 * an agent in it. What it throws is shown to them.
	 */
	readonly find: (query: string, ctx: Ctx<PiRoamPrincipal>) => Promise<readonly Static<typeof RemoteRepo>[]>;
}

export const RepoSources = placesPlugin.registry<RepoSource, readonly RepoSource[]>("repo-sources", { version: 1 });

/** The repos that sessions work on, as `host/owner/repo`. It checks no caller: only for the server's own code. */
export const WorkstreamRepos = placesPlugin.local("workstream-repos", {
	version: 1,
	params: {},
	members: {
		/** Those of the nearest workstream around the session; none without one. */
		of: method(obj({ session: SessionId }), arr(str())),
		/** Those of every workstream, each once. */
		all: method(obj({}), arr(str())),
	},
});

/**
 * What every profile and workstream is for, each repo with its folder on This device (`""`: not there). It checks no
 * caller: only for the server's own code.
 */
export const PlaceNotes = placesPlugin.local("place-notes", {
	version: 1,
	params: {},
	members: {
		all: method(
			obj({}),
			arr(obj({ workspace: WorkspaceId, about: str(), repos: arr(obj({ identity: str(), path: str() })) })),
		),
	},
});
