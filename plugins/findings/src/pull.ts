// A pull request as `gh` reads it in the folder a conversation works in. Worker code only.
import { invalid } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import type { Comment, Pull } from "../contract.ts";
import { type Repo, run } from "./repo.ts";

const COMMENTS_MAX = 100;
const TEXT_MAX = 4000;

const QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) { pullRequest(number: $number) {
    title headRefOid viewerDidAuthor author { login }
    reviewThreads(first: 100) { nodes { isResolved
      first: comments(first: 1) { nodes { ...said path line } }
      last: comments(last: 1) { nodes { viewerDidAuthor } }
    } }
    reviews(last: 30) { nodes { ...said } }
    comments(last: 50) { nodes { ...said } }
  } }
}
fragment said on Comment { ... on PullRequestReviewComment { fullDatabaseId } ... on PullRequestReview { fullDatabaseId }
  ... on IssueComment { fullDatabaseId } viewerDidAuthor bodyText author { login } }`;

interface Nodes<T> {
	readonly nodes: readonly T[];
}

interface Said {
	readonly fullDatabaseId: string | number | null;
	readonly viewerDidAuthor: boolean;
	readonly bodyText: string;
	readonly author: { readonly login: string } | null;
	readonly path?: string;
	readonly line?: number | null;
}

interface Answer {
	readonly data: {
		readonly repository: {
			readonly pullRequest: {
				readonly title: string;
				readonly headRefOid: string;
				readonly viewerDidAuthor: boolean;
				readonly author: { readonly login: string } | null;
				readonly reviewThreads: Nodes<{
					readonly isResolved: boolean;
					readonly first: Nodes<Said>;
					readonly last: Nodes<{ readonly viewerDidAuthor: boolean }>;
				}>;
				readonly reviews: Nodes<Said>;
				readonly comments: Nodes<Said>;
			};
		};
	};
}

export async function pullAt(
	env: ExecutionEnv,
	{ name, root }: Repo,
	number: number,
	context: Parameters<typeof run>[3],
): Promise<Pull> {
	const [host = "", owner, repo, ...rest] = name.split("/");

	if (owner === undefined || repo === undefined || rest.length > 0) {
		throw invalid("args", "This folder's origin is no repository on GitHub.");
	}

	const query = ["api", "graphql", "--hostname", host, "-f", `query=${QUERY}`];
	const of = ["-f", `owner=${owner}`, "-f", `name=${repo}`, "-F", `number=${String(number)}`];
	const { out, complaint } = await run(env, root, ["gh", ...query, ...of], context);

	if (out === undefined) {
		throw invalid("args", `gh couldn't read pull request ${String(number)}: ${complaint}`);
	}

	const pull = (JSON.parse(out) as Answer).data.repository.pullRequest;

	const threads = pull.reviewThreads.nodes
		.filter(({ isResolved, last }) => !isResolved && last.nodes[0]?.viewerDidAuthor !== true)
		.flatMap(({ first }) => first.nodes)
		.map((said) => commentFrom(said, true));

	const others = [...pull.reviews.nodes, ...pull.comments.nodes]
		.filter(({ viewerDidAuthor, bodyText }) => !viewerDidAuthor && bodyText.trim() !== "")
		.map((said) => commentFrom(said, false));

	return {
		host,
		repo: `${owner}/${repo}`,
		number,
		title: pull.title.slice(0, 300),
		by: pull.author?.login ?? "",
		mine: pull.viewerDidAuthor,
		head: pull.headRefOid,
		comments: pull.viewerDidAuthor ? [...threads, ...others].slice(0, COMMENTS_MAX) : [],
	};
}

const commentFrom = ({ fullDatabaseId, author, bodyText, path, line }: Said, thread: boolean): Comment => ({
	id: String(fullDatabaseId ?? 0),
	by: author?.login ?? "",
	text: bodyText.slice(0, TEXT_MAX),
	...(path === undefined ? {} : { file: path }),
	...(line === undefined || line === null ? {} : { line }),
	thread,
});
