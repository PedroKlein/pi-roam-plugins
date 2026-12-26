import type { Static } from "@earendil-works/pi-roam/v1";
import type { RepoConnection, RepoReference } from "../contract.ts";

export type Connection = Static<typeof RepoConnection>;
export type Reference = Static<typeof RepoReference>;

/** The message for each kind of connection, from where it starts and from where it ends. */
export const VERBS = {
	"depends-on": ["dependsOn", "neededBy"],
	"deploys-to": ["deploysTo", "deployedFrom"],
	configures: ["configures", "configuredBy"],
	"shared-lib": ["sharesLibrary", "sharesLibrary"],
	imports: ["imports", "importedBy"],
	consumes: ["consumes", "consumedBy"],
	related: ["relatesTo", "relatedTo"],
} as const;

/** A connection as `repo` sees it: the other repo, and whether `repo` is where it starts. */
export interface Link {
	readonly connection: Connection;
	readonly other: string;
	readonly outgoing: boolean;
}

export function linksOf(repo: string, connections: readonly Connection[]): readonly Link[] {
	return connections.flatMap((connection): Link[] => {
		if (connection.from === repo) {
			return [{ connection, other: connection.to, outgoing: true }];
		}

		return connection.to === repo ? [{ connection, other: connection.from, outgoing: false }] : [];
	});
}

/** The words on a repo's row: its name, then its owner, with the host when it isn't github.com. */
export function repoWords(identity: string): { readonly name: string; readonly owner: string } {
	const [host = "", owner = "", name = identity] = identity.split("/");

	return { name, owner: host === "github.com" ? owner : `${host}/${owner}` };
}

/** The repos and references, then any repo only a connection names, so every connection can be seen and removed. */
export function shownRepos(
	repos: readonly string[],
	references: readonly Reference[],
	connections: readonly Connection[],
): readonly string[] {
	return [...new Set([...repos, ...references.map((r) => r.repo), ...connections.flatMap((c) => [c.from, c.to])])];
}
