// What a review says on GitHub, as whoever `gh` is signed in as on the device Pi runs on. Server code only.
import { execFile } from "node:child_process";
import type { Finding, Pull, Review } from "../contract.ts";
import { commentOf, toPost } from "./review.ts";

const WAIT_MS = 30_000;
const OUTPUT_MAX = 50_000_000;
const QUOTE_MAX = 300;

interface Changed {
	readonly file: string;
	/** Missing for a file that is too large, or not text. */
	readonly patch: string | null;
}

/** One review with all comments, each on its line where GitHub takes one there, else in the review's own text. */
export async function postReview(review: Review, pull: Pull, approve: boolean): Promise<void> {
	const comments = toPost(review).map(({ file, line, choice }) => ({ file, line, body: choice?.say ?? "" }));
	const open = comments.some(({ file, line }) => file !== undefined && line !== undefined) ? await linesOf(pull) : [];

	const isOnLine = ({ file, line }: (typeof comments)[number]): boolean =>
		open.some((each) => each.file === file && line !== undefined && each.lines.has(line));

	await gh(pull, "reviews", {
		commit_id: pull.head,
		event: approve ? "APPROVE" : "COMMENT",
		body: comments
			.filter((comment) => !isOnLine(comment))
			.map(({ file, line, body }) => (file === undefined ? body : `${placeOf(file, line)}\n${body}`))
			.join("\n\n"),
		comments: comments.filter(isOnLine).map(({ file, line, body }) => ({ path: file, line, side: "RIGHT", body })),
	});
}

/** One reply: in the comment's thread, or below the pull request with a quote of it. */
export async function postReply(review: Review, pull: Pull, { comment, choice }: Finding): Promise<void> {
	const said = commentOf(review, comment);
	const body = choice?.say ?? "";

	if (said?.thread === true) {
		await gh(pull, `comments/${said.id}/replies`, { body });
	} else {
		const quote = (said?.text ?? "").slice(0, QUOTE_MAX).replace(/^/gm, "> ");
		await gh({ ...pull, kind: "issues" }, "comments", { body: `${quote}\n\n${body}` });
	}
}

const placeOf = (file: string, line: number | undefined): string =>
	`\`${file}\`${line === undefined ? "" : `, line ${String(line)}`}:`;

/** The lines of each changed file that the pull request shows, as they are after it. */
async function linesOf(pull: Pull): Promise<{ file: string; lines: Set<number> }[]> {
	const said = await gh(pull, "files?per_page=100", undefined, "--paginate", "--jq", ".[] | {file: .filename, patch}");

	return said
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line) as Changed)
		.map(({ file, patch }) => ({ file, lines: shownIn(patch ?? "") }));
}

function shownIn(patch: string): Set<number> {
	const lines = new Set<number>();
	let at = 0;

	for (const row of patch.split("\n")) {
		const start = /^@@ -\S+ \+(\d+)/.exec(row)?.[1];

		if (start !== undefined) {
			at = Number(start);
		} else if (row.startsWith("+") || row.startsWith(" ")) {
			lines.add(at);
			at += 1;
		}
	}

	return lines;
}

async function gh(
	{ host, repo, number, kind = "pulls" }: Pull & { readonly kind?: "issues" | "pulls" },
	path: string,
	body?: object,
	...more: readonly string[]
): Promise<string> {
	const sends = body === undefined ? [] : ["--method", "POST", "--input", "-"];
	const args = ["api", "--hostname", host, `repos/${repo}/${kind}/${String(number)}/${path}`, ...sends, ...more];
	const env = { ...process.env, GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" };

	return new Promise((resolve, reject) => {
		const child = execFile("gh", args, { env, timeout: WAIT_MS, maxBuffer: OUTPUT_MAX }, (error, out, complaint) => {
			if (error === null) {
				resolve(out);
			} else if (error.code === "ENOENT") {
				reject(new Error("There is no gh in the PATH that Pi started with."));
			} else {
				const [first = ""] = complaint.trim().split("\n", 1);
				reject(new Error(first === "" ? error.message : first));
			}
		});

		child.stdin?.on("error", () => undefined);
		child.stdin?.end(body === undefined ? "" : JSON.stringify(body));
	});
}
