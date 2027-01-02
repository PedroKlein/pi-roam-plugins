// What the facets share: a review with its findings, what people chose, and what is kept about its repo.
import {
	arr,
	bool,
	described,
	EpochMs,
	type IdOf,
	int,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	type RequestId,
	type Static,
	str,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { findingsPlugin } from "./plugin.ts";

export const FINDINGS_MAX = 100;

export const Title = str({ min: 1, max: 120 });
const Line = str({ min: 1, max: 1000 });
const Short = str({ min: 1, max: 300 });
/** What may be written on GitHub in one go. */
export const Words = str({ max: 4000 });
const Lines = int({ min: -100_000, max: 100_000 });

export const RepoName = str({ min: 1, max: 300 });

export const FindingId = str({ min: 1, max: 60, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });

const Risk = oneOf("security", "data", "undo");

const Fix = obj({
	title: described(Short, "What the fix does, in a few words."),
	about: opt(described(Line, "What speaks for it or against it, in one line.")),
	lines: described(
		Lines,
		"A number: your estimate of the source lines it adds over all files, less those it removes, tests left out. May be below 0.",
	),
});

/** A way to fix a finding. */
export type Fix = Static<typeof Fix>;

const CommentId = str({ min: 1, max: 40, pattern: "^[0-9]+$" });

const Comment = obj({
	id: CommentId,
	by: str({ max: 100 }),
	text: Words,
	file: opt(str({ max: 1000 })),
	line: opt(int({ min: 1 })),
	/** On a line of the code, where a reply joins its thread. */
	thread: bool(),
});

export type Comment = Static<typeof Comment>;

export const Pull = obj({
	host: str({ max: 200, pattern: "^[A-Za-z0-9.-]+$" }),
	/** `owner/name`. */
	repo: str({ max: 200, pattern: "^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$" }),
	number: int({ min: 1 }),
	title: str({ max: 300 }),
	by: str({ max: 100 }),
	/** Whoever `gh` is signed in as opened it. */
	mine: bool(),
	/** The commit that was reviewed. */
	head: str({ max: 64, pattern: "^[0-9a-f]+$" }),
	/** What others said of one's own and nobody settled or answered yet. */
	comments: arr(Comment, { max: 100 }),
});

/** A pull request under review. */
export type Pull = Static<typeof Pull>;

const SAID = {
	id: described(FindingId, "Your short name for it, in kebab case. Use the same one for what was left before."),
	title: described(Short, "What is wrong, in a few plain words."),
	who: opt(
		described(
			Line,
			"Who hits it, and when, in one line. Check in the code who can reach it. Omit it when nobody can.",
		),
	),
	breaks: described(Line, "What breaks for them, in one line. To remove code: why it can go."),
	file: opt(described(str({ min: 1, max: 1000 }), "The file, from the repo's root, without the line.")),
	line: opt(int({ min: 1 })),
	proof: opt(
		described(
			str({ min: 1, max: 4000 }),
			"The failing test or the steps, and what came out. Omit it when you ran nothing: it then shows as a guess.",
		),
	),
	fixes: described(
		arr(Fix, { min: 1, max: 3 }),
		"Ways to fix it, the one you would take first. Give a small and a larger one when both make sense.",
	),
	risk: opt(described(Risk, "For what a person must decide: security, lost data, or something that can't be undone.")),
	leave: opt(
		described(
			Line,
			"Why you would leave it, in one line. Give it when nobody hits it or the fix costs more than the problem.",
		),
	),
	from: opt(described(FindingId, "On a second look: the finding whose fix caused this one.")),
	comment: opt(described(CommentId, "On your person's own pull request: the id of the comment this answers.")),
	say: opt(
		described(
			Words,
			"On a pull request: the comment or the reply as your person would write it, short, without your name.",
		),
	),
};

export const NewFinding = obj(SAID);

/** A finding as an agent reports it. */
export type NewFinding = Static<typeof NewFinding>;

const Choice = obj({ fix: opt(int({ min: 0, max: 2 })), say: opt(Words), why: opt(Line) });

/** What a person wants done about a finding: the fix with that number, words for GitHub, or nothing. */
export type Choice = Static<typeof Choice>;

const Outcome = obj({ lines: Lines, note: opt(Line) });

const Finding = obj({
	...SAID,
	round: int({ min: 1 }),
	/** The file's content when it was found, by its git hash. */
	blob: opt(str()),
	choice: opt(Choice),
	/** What a person settled on; it then no longer changes. */
	settled: opt(oneOf("fix", "left", "said")),
	/** What was to be said is on GitHub. */
	posted: opt(bool()),
	outcome: opt(Outcome),
});

export type Finding = Static<typeof Finding>;

export const Mode = oneOf("fix", "cut");

export const Review = obj({
	about: str({ max: 200 }),
	repo: RepoName,
	mode: Mode,
	round: int({ min: 1 }),
	/** False while the agent still looks. */
	told: bool(),
	done: bool(),
	findings: arr(Finding, { max: FINDINGS_MAX }),
	pull: opt(Pull),
	/** The fixes of one's own pull request were pushed. */
	pushed: opt(bool()),
	/** The row in the Inbox that waits for a choice. */
	waiting: opt(str<RequestId>()),
});

/** A review: `mode` `cut` looks for code to take away. */
export type Review = Static<typeof Review>;

export const Left = obj({
	id: FindingId,
	title: Short,
	why: str(),
	/** A person wrote `why`. */
	said: bool(),
	at: EpochMs,
	file: opt(str()),
	blob: opt(str()),
	/** The file changed since. */
	changed: bool(),
});

/** A finding that people left. */
export type Left = Static<typeof Left>;

const Rule = oneOf("proof", "hold", "ask");

export type Rule = Static<typeof Rule>;

export const Rules = obj({ proof: bool(), hold: bool(), ask: bool() });

export const UsedBy = str({ max: 4000 });

/** What is kept about a repo for its next reviews. */
export const Memory = obj({ who: UsedBy, fixed: int(), left: arr(Left), rules: Rules });

export type Memory = Static<typeof Memory>;

/** A review of one change or folder, in the session whose agent did it. */
export const ReviewKind = findingsPlugin.thing("review", {
	version: 1,
	make: { atLeast: participant },
	input: obj({ about: str({ max: 200 }), repo: RepoName, mode: Mode, pull: opt(Pull) }),
	state: { review: Review, memory: Memory },
	methods: {
		/** Agents only. `again` starts a second look; `blobs` has the hash of each finding's file. */
		report: method(
			obj({
				findings: arr(NewFinding, { max: FINDINGS_MAX }),
				again: bool(),
				blobs: arr(obj({ id: FindingId, blob: str() })),
			}),
			Review,
		),
		/** Agents only: a fix is in, with the lines it really took. */
		fixed: method(obj({ id: FindingId, outcome: Outcome }), Review),
		/** Agents only: the files of these findings changed since they were left. */
		changed: method(obj({ ids: arr(FindingId) }), nul()),
		/** Null takes the choice back. */
		choose: method(obj({ id: FindingId, choice: opt(Choice) }), nul()),
		/**
		 * Settles every open finding as chosen, or as the agent suggests; answers those to fix. Comments on someone else's
		 * pull request go to GitHub with it, replies on one's own once nothing is left to fix. Only Pi's owner may post.
		 */
		settle: method(obj({ approve: opt(bool()) }), arr(Finding)),
		/** Sends the replies that still wait. */
		send: method(obj({}), nul()),
		/** Agents only: the session pushed. */
		pushed: method(obj({}), nul()),
		finish: method(obj({}), nul()),
		who: method(obj({ text: UsedBy }), nul()),
		bringBack: method(obj({ id: FindingId }), nul()),
		rule: method(obj({ rule: Rule, on: bool() }), nul()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["review", "memory"], atLeast: viewer },
		tell: {
			label: messages.message("tickReport"),
			gives: ["read", "report", "fixed", "changed", "pushed"],
			atLeast: participant,
		},
		decide: {
			label: messages.message("tickChoose"),
			for: "people",
			gives: ["read", "choose", "settle", "send", "finish", "who", "bringBack", "rule"],
			atLeast: participant,
		},
	},
});

/** A review that waits for a choice, in the Inbox until somebody made it. */
export const ToChoose = findingsPlugin.request("to-choose", {
	version: 1,
	input: obj({ workspace: WorkspaceId, review: str<IdOf<typeof ReviewKind>>(), count: int(), worth: int() }),
	answer: lit("done"),
	answeredBy: { atLeast: participant },
	title: messages.message("findings"),
	describe: ({ count, worth }) =>
		`${String(count)} ${count === 1 ? "finding" : "findings"}, ${String(worth)} worth a look`,
});

export const ReviewView = findingsPlugin.view("review");

export const RepoView = findingsPlugin.view("repo");

export type ReviewId = IdOf<typeof ReviewKind>;

export const ReviewId = str<ReviewId>();
