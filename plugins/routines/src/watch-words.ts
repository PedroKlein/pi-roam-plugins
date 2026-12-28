// What a routine looks at outside of Roam, in words, the same for a person and an agent.
import type { Watched } from "../contract.ts";

const GITHUB = {
	opened: "For each new pull request",
	changed: "For each pull request that is opened or gets new commits",
	review: "When a review is asked of you",
	issue: "For each new issue",
	check: "When a check fails",
} as const;

/** `watched` in words. */
export function watchWords(watched: Watched): string {
	if (watched.kind === "lines") {
		return `For each new line of "${watched.command}", every ${minutes(watched.minutes)}`;
	}

	const { is, repo, label, branch } = watched;

	return [
		GITHUB[is],
		...(repo === "" ? [] : [`in ${repo}`]),
		...(label === undefined ? [] : [`with the label ${label}`]),
		...(branch === undefined ? [] : [is === "check" ? `on ${branch}` : `into ${branch}`]),
	].join(" ");
}

const minutes = (count: number): string => (count === 1 ? "minute" : `${String(count)} minutes`);
