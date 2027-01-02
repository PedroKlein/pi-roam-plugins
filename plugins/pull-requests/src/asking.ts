// What a session is asked when its pull request can't be merged.
import type { Pull } from "../contract.ts";

type Broken = Pick<Pull, "url" | "base" | "branch" | "checks" | "conflicts">;

/** The names and words of checks come from the repository's own workflows, so they are quoted as data. */
export function fixText({ url, base, branch, checks: { failed }, conflicts }: Broken): string {
	const checks = failed.map(({ name, about, url: at }) => `- ${JSON.stringify({ name, about, url: at })}`);

	return [
		`Your pull request ${url} can't be merged yet.`,
		...(checks.length === 0 ? [] : ["", "These checks failed:", ...checks]),
		...(conflicts ? ["", `It conflicts with ${base}. Bring ${base} into ${branch} and resolve the conflicts.`] : []),
		"",
		...(checks.length === 0
			? []
			: [
					"Find out why before you change anything: `gh run view <run> --log-failed` prints the log of a failed GitHub run, whose number is in its address. Run the same check here before you push.",
				]),
		`Fix the cause, commit, and push to ${branch}. Don't skip or weaken a check, and don't merge the pull request. If the failure has nothing to do with your change, say so instead.`,
	].join("\n");
}
