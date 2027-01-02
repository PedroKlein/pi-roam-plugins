// What GitHub says about the pull requests of whoever `gh` is signed in as, and the one thing it is told: to merge.
import { execFile } from "node:child_process";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import type { Comment, Pull } from "../contract.ts";

const WAIT_MS = 30_000;
const OUTPUT_MAX = 20_000_000;
const TEXT_MAX = 600;

const NEEDS_GH =
	"There is no gh in the PATH that Pi started with. Install it, or start Pi from a terminal that has it.";

/** What GitHub alone knows of a pull request. */
export interface OnGitHub extends Omit<Pull, "session" | "auto" | "tries" | "fixing"> {
	/** How its repository merges by default, as a flag of `gh`. */
	readonly way: string;
}

const QUERY = `query {
  viewer {
    open: pullRequests(first: 50, states: OPEN, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ...pull } }
    merged: pullRequests(first: 20, states: MERGED, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { ...pull } }
  }
}
fragment pull on PullRequest {
  url number title isDraft headRefName headRefOid baseRefName mergedAt mergeable mergeStateStatus reviewDecision
  repository { nameWithOwner viewerDefaultMergeMethod }
  latestReviews(first: 10) { nodes { state author { login } } }
  reviewThreads(first: 50) { nodes { isResolved comments(first: 1) { nodes { author { login } path line bodyText url } } } }
  commits(last: 1) { nodes { commit { statusCheckRollup { contexts(first: 50) { nodes {
    __typename
    ... on CheckRun { name conclusion status detailsUrl title }
    ... on StatusContext { context state targetUrl description }
  } } } } } }
}`;

interface Nodes<T> {
	readonly nodes: readonly T[];
}

interface CheckRun {
	readonly __typename: "CheckRun";
	readonly name: string;
	readonly status: string;
	readonly conclusion: string | null;
	readonly detailsUrl: string | null;
	readonly title: string | null;
}

interface StatusContext {
	readonly __typename: "StatusContext";
	readonly context: string;
	readonly state: string;
	readonly targetUrl: string | null;
	readonly description: string | null;
}

interface Author {
	readonly author: { readonly login: string } | null;
}

interface Said extends Author {
	readonly path: string;
	readonly line: number | null;
	readonly bodyText: string;
	readonly url: string;
}

interface Asked {
	readonly url: string;
	readonly number: number;
	readonly title: string;
	readonly isDraft: boolean;
	readonly headRefName: string;
	readonly headRefOid: string;
	readonly baseRefName: string;
	readonly mergedAt: string | null;
	readonly mergeable: string;
	readonly mergeStateStatus: string;
	readonly reviewDecision: string | null;
	readonly repository: { readonly nameWithOwner: string; readonly viewerDefaultMergeMethod: string };
	readonly latestReviews: Nodes<Author & { readonly state: string }>;
	readonly reviewThreads: Nodes<{ readonly isResolved: boolean; readonly comments: Nodes<Said> }>;
	readonly commits: Nodes<{
		readonly commit: {
			readonly statusCheckRollup: { readonly contexts: Nodes<CheckRun | StatusContext> } | null;
		};
	}>;
}

interface Answer {
	readonly data: { readonly viewer: { readonly open: Nodes<Asked>; readonly merged: Nodes<Asked> } };
}

/** The open ones and the last merged ones on `host`. */
export async function pullsOn(host: string): Promise<OnGitHub[]> {
	const said = await gh("api", "graphql", "--hostname", host, "-f", `query=${QUERY}`);
	const { viewer } = (JSON.parse(said) as Answer).data;

	return [...viewer.open.nodes, ...viewer.merged.nodes].map(pullOf);
}

/** Merges `head` the way the repository prefers; GitHub refuses once the branch has moved on. */
export async function mergeOnGitHub({ url, way }: OnGitHub, head: string): Promise<void> {
	await gh("pr", "merge", url, way, "--match-head-commit", head);
}

/** The hosts `gh` is signed in to: it names each on a line of its own, and fails when one of them is out of reach. */
export async function signedIn(): Promise<string[]> {
	const { said, error } = await run(["auth", "status"]);
	const hosts = said.match(/^[\w-]+(?:\.[\w-]+)+$/gm) ?? [];

	if (hosts.length === 0) {
		throw error ?? new Error("gh isn't signed in. Run `gh auth login` in a terminal.");
	}

	return [...new Set(hosts)];
}

/** Of a check, its state of a status; of a run, how it ended. */
const FAILED = new Set(["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED", "ACTION_REQUIRED", "STARTUP_FAILURE"]);
const RUNNING = new Set(["PENDING", "EXPECTED"]);

function pullOf(asked: Asked): OnGitHub {
	const contexts = asked.commits.nodes[0]?.commit.statusCheckRollup?.contexts.nodes ?? [];

	const checks = contexts.map((check) =>
		check.__typename === "CheckRun"
			? {
					name: check.name,
					about: check.title ?? "",
					url: check.detailsUrl ?? "",
					state: check.status === "COMPLETED" ? (check.conclusion ?? "") : "PENDING",
				}
			: {
					name: check.context,
					about: check.description ?? "",
					url: check.targetUrl ?? "",
					state: check.state,
				},
	);

	const approved = asked.latestReviews.nodes.find(({ state }) => state === "APPROVED");

	return {
		url: asked.url,
		repo: asked.repository.nameWithOwner,
		way: `--${asked.repository.viewerDefaultMergeMethod.toLowerCase()}`,
		number: asked.number,
		title: oneLine(asked.title),
		base: asked.baseRefName,
		branch: asked.headRefName,
		head: asked.headRefOid,
		isDraft: asked.isDraft,
		mergedAt: asked.mergedAt === null ? null : (Date.parse(asked.mergedAt) as EpochMs),
		checks: {
			failed: checks
				.filter(({ state }) => FAILED.has(state))
				.map(({ name, about, url }) => ({ name: oneLine(name), about: oneLine(about), url })),
			passed: checks
				.filter(({ state }) => !FAILED.has(state) && !RUNNING.has(state))
				.map(({ name }) => oneLine(name)),
			running: checks.filter(({ state }) => RUNNING.has(state)).length,
		},
		conflicts: asked.mergeable === "CONFLICTING",
		ready: !asked.isDraft && ["CLEAN", "HAS_HOOKS"].includes(asked.mergeStateStatus),
		review: reviewOf(asked.reviewDecision, approved !== undefined),
		approvedBy: approved?.author?.login ?? "",
		comments: asked.reviewThreads.nodes
			.filter(({ isResolved }) => !isResolved)
			.flatMap(({ comments }) => comments.nodes.slice(0, 1))
			.map(commentOf),
	};
}

function reviewOf(decision: string | null, isApproved: boolean): Pull["review"] {
	if (decision === "CHANGES_REQUESTED") {
		return "changes";
	}

	if (decision === "REVIEW_REQUIRED") {
		return "asked";
	}

	return decision === "APPROVED" || isApproved ? "approved" : "none";
}

const commentOf = ({ author, path, line, bodyText, url }: Said): Comment => ({
	by: author?.login ?? "",
	where: line === null ? path : `${path}:${String(line)}`,
	text: bodyText.slice(0, TEXT_MAX),
	url,
});

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim().slice(0, 200);

/** What `gh` prints; it fails with what `gh` says is wrong. */
async function gh(...args: readonly string[]): Promise<string> {
	const { out, error } = await run(args);

	if (error !== undefined) {
		throw error;
	}

	return out;
}

interface Ran {
	readonly out: string;
	/** All it printed, its complaints too. */
	readonly said: string;
	readonly error?: Error;
}

async function run(args: readonly string[]): Promise<Ran> {
	return new Promise((resolve) => {
		const env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" };

		execFile("gh", args, { env, timeout: WAIT_MS, maxBuffer: OUTPUT_MAX }, (error, out, complaint) => {
			const said = `${out}\n${complaint}`;

			if (error === null) {
				resolve({ out, said });
			} else if (error.code === "ENOENT") {
				resolve({ out, said, error: new Error(NEEDS_GH) });
			} else {
				const [first = ""] = complaint.trim().split("\n", 1);
				resolve({ out, said, error: new Error(first === "" ? error.message : first) });
			}
		});
	});
}
