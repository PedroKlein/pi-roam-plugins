// What the facets share: a review with its findings, what people chose, and what is kept about its repo.
import {
	arr,
	bool,
	described,
	EpochMs,
	type IdOf,
	int,
	method,
	nul,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { findingsPlugin } from "./plugin.ts";

export const FINDINGS_MAX = 100;

export const Title = str({ min: 1, max: 120 });
const Line = str({ min: 1, max: 300 });
const Lines = int({ min: -100_000, max: 100_000 });

export const RepoName = str({ min: 1, max: 300 });

export const FindingId = str({ min: 1, max: 60, pattern: "^[a-z0-9]+(-[a-z0-9]+)*$" });

const Risk = oneOf("security", "data", "undo");

const Where = obj({ file: str({ min: 1, max: 1000 }), line: opt(int({ min: 1 })) });

const Fix = obj({
	title: described(Title, "What the fix does, in at most 120 characters."),
	about: opt(described(Line, "What speaks for it or against it, in at most 300 characters.")),
	lines: described(
		Lines,
		"Your estimate of the source lines it adds over all files, less those it removes, tests left out. May be below 0.",
	),
});

/** A way to fix a finding. */
export type Fix = Static<typeof Fix>;

const Proof = obj({
	kind: described(oneOf("test", "steps"), "`test`: a test that fails now. `steps`: what to do to see it."),
	text: described(str({ min: 1, max: 4000 }), "The steps, and what came out against what should have."),
});

const SAID = {
	id: described(FindingId, "Your short name for it, in kebab case. Use the same one for what was left before."),
	title: described(Title, "What is wrong, in at most 120 characters."),
	who: opt(
		described(
			Line,
			"Who hits it, and when, in at most 300 characters. Check in the code who can reach it. Omit it when nobody can.",
		),
	),
	breaks: described(Line, "What breaks for them, in at most 300 characters. To remove code: why it can go."),
	where: opt(described(Where, "The file, from the repo's root.")),
	proof: opt(
		described(Proof, "How you saw it happen. Omit it when you only read the code: it then shows as a guess."),
	),
	fixes: described(
		arr(Fix, { min: 1, max: 3 }),
		"Ways to fix it, the one you would take first. Give a small and a larger one when both make sense.",
	),
	risk: opt(described(Risk, "For what a person must decide: security, lost data, or something that can't be undone.")),
	leave: opt(
		described(
			Line,
			"Why you would leave it, in at most 300 characters. Give it when nobody hits it or the fix costs more than the problem.",
		),
	),
	from: opt(described(FindingId, "On a second look: the finding whose fix caused this one.")),
};

export const NewFinding = obj(SAID);

/** A finding as an agent reports it. */
export type NewFinding = Static<typeof NewFinding>;

const Choice = obj({ fix: opt(int({ min: 0, max: 2 })), why: opt(Line) });

/** What a person wants done about a finding: the fix with that number, or none. */
export type Choice = Static<typeof Choice>;

const Outcome = obj({ lines: Lines, note: opt(Line) });

const Finding = obj({
	...SAID,
	round: int({ min: 1 }),
	/** The file's content when it was found, by its git hash. */
	blob: opt(str()),
	choice: opt(Choice),
	/** What a person settled on; it then no longer changes. */
	settled: opt(oneOf("fix", "left")),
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
});

/** A review: `mode` `cut` looks for code to take away. */
export type Review = Static<typeof Review>;

export const Left = obj({
	id: FindingId,
	title: Title,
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
	input: obj({ about: str({ max: 200 }), repo: RepoName, mode: Mode }),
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
		/** Settles every open finding as chosen, or as the agent suggests; answers those to fix. */
		settle: method(obj({}), arr(Finding)),
		finish: method(obj({}), nul()),
		who: method(obj({ text: UsedBy }), nul()),
		bringBack: method(obj({ id: FindingId }), nul()),
		rule: method(obj({ rule: Rule, on: bool() }), nul()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["review", "memory"], atLeast: viewer },
		tell: {
			label: messages.message("tickReport"),
			gives: ["read", "report", "fixed", "changed"],
			atLeast: participant,
		},
		decide: {
			label: messages.message("tickChoose"),
			for: "people",
			gives: ["read", "choose", "settle", "finish", "who", "bringBack", "rule"],
			atLeast: participant,
		},
	},
});

export const ReviewView = findingsPlugin.view("review");

export const RepoView = findingsPlugin.view("repo");

export type ReviewId = IdOf<typeof ReviewKind>;

export const ReviewId = str<ReviewId>();
