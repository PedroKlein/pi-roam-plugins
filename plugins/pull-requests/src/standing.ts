// Where a pull request stands: what it needs from the person, or what it waits for.
import type { Pull } from "../contract.ts";

export type Standing =
	| "failed"
	| "conflicts"
	| "changes"
	| "comments"
	| "ready"
	| "fixing"
	| "running"
	| "draft"
	| "waiting"
	| "merged";

/** The first that holds is the one that matters. */
export function standingOf({ mergedAt, checks, conflicts, fixing, ...pull }: Pull): Standing {
	if (mergedAt !== null) {
		return "merged";
	}

	const isBroken = checks.failed.length > 0 || conflicts;

	if (fixing && (isBroken || pull.comments.length > 0)) {
		return "fixing";
	}

	if (isBroken) {
		return checks.failed.length > 0 ? "failed" : "conflicts";
	}

	if (pull.comments.length > 0) {
		return "comments";
	}

	if (pull.review === "changes") {
		return "changes";
	}

	if (checks.running > 0) {
		return "running";
	}

	if (pull.isDraft) {
		return "draft";
	}

	return pull.ready ? "ready" : "waiting";
}

const NEEDS: ReadonlySet<Standing> = new Set(["failed", "conflicts", "changes", "comments", "ready"]);

export const needsYou = (pull: Pull): boolean => NEEDS.has(standingOf(pull));
