// What GitHub says about a repository, asked for with `gh`, and what of it a run is told.
import type { Values, Watched } from "../contract.ts";
import type { Item } from "./watching.ts";

type Asked = Extract<Watched, { kind: "github" }>;

/** The most `gh` is asked for. */
export const LIMIT = 100;

const PULL = "number,title,url,author,headRefName,baseRefName,headRefOid,createdAt";
const ISSUE = "number,title,url,author,createdAt";
const RUN = "databaseId,attempt,displayTitle,workflowName,headBranch,url,updatedAt";

/** An app started without a shell often has a shorter PATH than a terminal. */
const NEEDS_GH =
	'command -v gh >/dev/null || { echo "There is no gh in the PATH that Pi started with. Install it, or start Pi from ' +
	'a terminal that has it" >&2; exit 127; }; ';

/** The command that asks for it. What a person typed is in variables, never a part of the command. */
export function askGitHub({ is, repo, label = "", branch = "" }: Asked): { command: string; values: Values } {
	const inRepo = repo === "" ? "" : '--repo "$routine_repo"';
	const labelled = label === "" ? "" : '--label "$routine_label"';
	const flag = is === "check" ? "--branch" : "--base";
	const onBranch = branch === "" ? "" : `${flag} "$routine_branch"`;

	const list = {
		pull: ["gh pr list --state open", inRepo, labelled, onBranch, `--json ${PULL}`],
		issue: ["gh issue list --state open", inRepo, labelled, `--json ${ISSUE}`],
		check: ["gh run list --status failure", inRepo, onBranch, `--json ${RUN}`],
	}[is === "check" || is === "issue" ? is : "pull"];

	const mine = is === "review" ? ['--search "review-requested:@me"'] : [];

	return {
		command: NEEDS_GH + [...list, ...mine, `--limit ${String(LIMIT)}`].filter((part) => part !== "").join(" "),
		values: [
			{ key: "routine_repo", value: repo },
			{ key: "routine_label", value: label },
			{ key: "routine_branch", value: branch },
		],
	};
}

interface Pull {
	readonly number: number;
	readonly title: string;
	readonly url: string;
	readonly author: { readonly login: string } | null;
	readonly headRefName: string;
	readonly baseRefName: string;
	readonly headRefOid: string;
	readonly createdAt: string;
}

interface FailedRun {
	readonly databaseId: number;
	readonly attempt: number;
	readonly displayTitle: string;
	readonly workflowName: string;
	readonly headBranch: string;
	readonly url: string;
	readonly updatedAt: string;
}

/** What `gh` printed, as things that can be new. */
export function itemsOf(is: Asked["is"], printed: string): Item[] {
	const all: unknown = JSON.parse(printed === "" ? "[]" : printed);

	if (is === "check") {
		return (all as FailedRun[]).map((run) => ({
			key: `run:${String(run.databaseId)}:${String(run.attempt)}`,
			title: `${run.workflowName} failed on ${run.headBranch}`,
			text: `The check "${run.workflowName}" failed on the branch ${run.headBranch}, for "${run.displayTitle}": ${run.url}`,
			at: Date.parse(run.updatedAt),
		}));
	}

	const what = is === "issue" ? "Issue" : "Pull request";

	return (all as Pull[]).map((each) => ({
		key: `${String(each.number)}${is === "changed" ? `:${each.headRefOid}` : ""}`,
		title: `${what} #${String(each.number)}: ${each.title}`,
		text:
			`${what} #${String(each.number)} "${each.title}" by ${each.author?.login ?? "somebody"}` +
			`${is === "issue" ? "" : `, from ${each.headRefName} into ${each.baseRefName}`}: ${each.url}`,
		at: Date.parse(each.createdAt),
	}));
}
