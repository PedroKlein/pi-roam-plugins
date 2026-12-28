const HTTP_OR_SSH_URL = /^(?:https?:\/\/|ssh:\/\/git@)([^/:@\s]+)(?::\d+)?\/([^/\s]+)\/([^/\s]+)$/;
const SCP_LIKE = /^git@([^:\s]+):([^/\s]+)\/([^/\s]+)$/;
const IDENTITY = /^([^/:@\s]+)\/([^/\s]+)\/([^/\s]+)$/;

/**
 * A repo's identity (`host/owner/repo`) from a URL or an identity: `https://host/owner/repo(.git)`,
 * `ssh://git@host/owner/repo.git`, `git@host:owner/repo.git` or `host/owner/repo`; `undefined` for anything else.
 */
export function identityOf(text: string): string | undefined {
	const trimmed = text
		.trim()
		.replace(/\/$/, "")
		.replace(/\.git$/, "");

	const match = HTTP_OR_SSH_URL.exec(trimmed) ?? SCP_LIKE.exec(trimmed) ?? IDENTITY.exec(trimmed);

	if (match === null) {
		return undefined;
	}

	const [, host, owner, repo] = match;

	return `${host ?? ""}/${owner ?? ""}/${repo ?? ""}`;
}

/** Whether two identities name one repo: hosts don't tell upper from lower case. */
export function sameRepo(a: string, b: string): boolean {
	return a.toLowerCase() === b.toLowerCase();
}

/** `owner/repo` of an identity. */
export function shortName(identity: string): string {
	return identity.split("/").slice(1).join("/");
}

/** The last part of an identity: the repo's own name. */
export function lastName(identity: string): string {
	return identity.split("/").at(-1) ?? identity;
}
