// A `gh` that answers with one pull request and keeps what was posted.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";

const GH = `#!/bin/sh
cd "$(dirname "$0")"
[ -f broken ] && { cat broken >&2; exit 1; }
case "$*" in
	*"api graphql"*) cat pull ;;
	*/files*) cat files ;;
	*) printf '%s\\t' "$4" >> posts; cat >> posts; echo >> posts ;;
esac
`;

export interface GitHub {
	/** Each post: where, and what. */
	readonly posts: () => [string, unknown][];
	readonly breaks: (words: string) => void;
	readonly works: () => void;
	readonly close: () => void;
}

export interface PullMade {
	readonly mine: boolean;
	readonly title?: string;
	/** Each by its id, from Rui: on a line, or below the pull request. */
	readonly threads?: readonly (readonly [string, string])[];
	readonly comments?: readonly (readonly [string, string])[];
}

/** `settings.ts` changes in its first two lines. */
export function gitHub({ mine, title = "Look at the file", threads = [], comments = [] }: PullMade): GitHub {
	const folder = mkdtempSync(join(tmpdir(), "gh-"));
	const at = (name: string) => join(folder, name);
	const path = process.env["PATH"] ?? "";
	process.env["PATH"] = `${folder}${delimiter}${path}`;
	writeFileSync(at("gh"), GH, { mode: 0o755 });
	writeFileSync(at("files"), `${JSON.stringify({ file: "settings.ts", patch: "@@ -1 +1,2 @@\n one\n+two" })}\n`);

	const said = ([id, text]: readonly [string, string]) => ({
		fullDatabaseId: id,
		viewerDidAuthor: false,
		bodyText: text,
		author: { login: "rui" },
	});

	const pullRequest = {
		title,
		headRefOid: "abc123",
		viewerDidAuthor: mine,
		author: { login: mine ? "ada" : "marta" },
		reviewThreads: {
			nodes: threads.map((each) => ({
				isResolved: false,
				first: { nodes: [{ ...said(each), path: "settings.ts", line: 2 }] },
				last: { nodes: [{ viewerDidAuthor: false }] },
			})),
		},
		reviews: { nodes: [] },
		comments: { nodes: comments.map(said) },
	};

	writeFileSync(at("pull"), JSON.stringify({ data: { repository: { pullRequest } } }));

	return {
		posts: () =>
			existsSync(at("posts"))
				? readFileSync(at("posts"), "utf8")
						.trim()
						.split("\n")
						.map((line) => line.split("\t"))
						.map(([where = "", what = ""]) => [where, JSON.parse(what)])
				: [],
		breaks: (words) => {
			writeFileSync(at("broken"), words);
		},
		works: () => {
			rmSync(at("broken"));
		},
		close: () => {
			process.env["PATH"] = path;
			rmSync(folder, { recursive: true });
		},
	};
}
