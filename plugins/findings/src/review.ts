// A review's writes and what follows from it. Pure: the server keeps what comes out, the page draws it.
import { invalid } from "@earendil-works/pi-roam/v1";
import type { Choice, Comment, Finding, Fix, Left, Memory, NewFinding, Review } from "../contract.ts";

/** How many times more code than said a fix may take before a smaller one is worth asking for. */
const FAR_OFF = 2;
const FAR_OFF_LINES = 10;

type Rules = Memory["rules"];

interface Reported {
	readonly findings: readonly NewFinding[];
	readonly again: boolean;
	readonly blobs: readonly { readonly id: string; readonly blob: string }[];
}

export function reported(review: Review, { findings, again, blobs }: Reported, left: readonly Left[]): Review {
	const ids = findings.map(({ id }) => id);
	const twice = ids.find((id, index) => ids.indexOf(id) !== index);

	if (twice !== undefined) {
		throw invalid("args", `Two findings have the id "${twice}".`);
	}

	if (again && open(review).length > 0) {
		throw invalid("args", "People still choose what to fix in the last look. Wait for them.");
	}

	const over = review.findings.find((each) => each.settled !== undefined && ids.includes(each.id));

	if (over !== undefined) {
		throw invalid("args", `"${over.id}" is settled already. Give a new finding an id of its own.`);
	}

	const round = again ? review.round + 1 : review.round;

	const stray = findings.find(({ comment }) => comment !== undefined && commentOf(review, comment) === undefined);

	if (stray !== undefined) {
		throw invalid("args", `"${stray.id}" answers a comment that the review doesn't have.`);
	}

	const added = findings.map((finding): Finding => {
		const blob = blobs.find(({ id }) => id === finding.id)?.blob;
		const before = left.find(({ id, changed }) => id === finding.id && !changed);

		return {
			...finding,
			...(before === undefined ? {} : { leave: before.why }),
			...(blob === undefined ? {} : { blob }),
			round,
		};
	});

	return {
		...review,
		round,
		told: true,
		done: false,
		findings: [...review.findings.filter(({ id }) => !ids.includes(id)), ...added],
	};
}

export function chosen(review: Review, id: string, choice: Choice | undefined): Review {
	const finding = found(review, id);

	if (finding.settled !== undefined) {
		throw invalid("args", `"${finding.title}" is settled already.`);
	}

	const ways = waysOf(review, finding);

	if ((choice?.fix !== undefined && !ways.includes("fix")) || (choice?.say !== undefined && !ways.includes("say"))) {
		throw invalid("args", `That can't be done about "${finding.title}".`);
	}

	if (choice?.fix !== undefined && finding.fixes[choice.fix] === undefined) {
		throw invalid("args", `"${finding.title}" has no such fix.`);
	}

	const { choice: _before, ...rest } = finding;

	return replaced(review, { ...rest, ...(choice === undefined ? {} : { choice }) });
}

export function settled(review: Review, rules: Rules): Review {
	const asks = undecided(review, rules)[0];

	if (asks !== undefined) {
		throw invalid("args", `Choose what to do about "${asks.title}" first.`);
	}

	const findings = review.findings.map((finding): Finding => {
		if (finding.settled !== undefined) {
			return finding;
		}

		const choice = choiceOf(review, finding, rules) ?? {};

		return { ...finding, choice, settled: ({ fix: "fix", say: "said", leave: "left" } as const)[wayOf(choice)] };
	});

	const { waiting: _waiting, pushed: _pushed, ...rest } = review;

	return { ...rest, findings, done: findings.every(({ settled: how }) => how === "left") };
}

/** With what was to be said on GitHub, all of it or only about `id`. */
export function posted(review: Review, id?: string): Review {
	const findings = review.findings.map((finding) =>
		finding.settled === "said" && (id === undefined || id === finding.id) ? { ...finding, posted: true } : finding,
	);

	return {
		...review,
		findings,
		done: findings.every(({ settled: how, posted: out }) => how === "left" || out === true),
	};
}

/** What a person can do about `finding`, in the order it is offered. */
export function waysOf({ pull }: Review, { comment }: Finding): readonly Way[] {
	if (pull?.mine === false) {
		return ["say", "leave"];
	}

	return comment === undefined ? ["fix", "leave"] : ["fix", "say", "leave"];
}

export type Way = "fix" | "say" | "leave";

export function wayOf(choice: Choice): Way {
	if (choice.fix !== undefined) {
		return "fix";
	}

	return choice.say === undefined ? "leave" : "say";
}

/** What would be said about `finding`, unless a person writes something else. */
export function wordsFor(review: Review, { say, title, breaks }: Finding): string {
	return say ?? (review.pull?.mine === false ? `${title}. ${breaks}` : "");
}

export function commentOf({ pull }: Review, id: string | undefined): Comment | undefined {
	return pull?.comments.find((each) => each.id === id);
}

/** Whether it goes through what others said on one's own pull request. */
export function answersComments({ pull, findings }: Review): boolean {
	return pull?.mine === true && findings.some(({ comment }) => comment !== undefined);
}

/** What people want said on GitHub and isn't there yet. */
export function toPost({ findings }: Review): Finding[] {
	return findings.filter((finding) => finding.settled === "said" && finding.posted !== true);
}

export function fixed(review: Review, id: string, outcome: NonNullable<Finding["outcome"]>): Review {
	const finding = found(review, id);

	if (finding.settled !== "fix") {
		throw invalid("args", `Nobody chose to fix "${id}". Leave the code as it is.`);
	}

	return replaced(review, { ...finding, outcome });
}

export function leftOf({ id, title, file, blob, breaks, leave, choice }: Finding, at: Left["at"]): Left {
	return {
		id,
		title,
		why: choice?.why ?? leave ?? breaks,
		said: choice?.why !== undefined,
		at,
		...(file === undefined ? {} : { file }),
		...(blob === undefined ? {} : { blob }),
		changed: false,
	};
}

/** What happens to `finding` as things stand; nothing where a person must say. */
export function choiceOf(review: Review, finding: Finding, rules: Rules): Choice | undefined {
	if (finding.choice !== undefined) {
		return finding.choice.say?.trim() === "" ? undefined : finding.choice;
	}

	const ways = waysOf(review, finding);
	const canFix = ways.includes("fix");

	if (canFix && finding.risk !== undefined && rules.ask) {
		return undefined;
	}

	if (finding.leave === undefined) {
		return canFix ? { fix: 0 } : { say: wordsFor(review, finding) };
	}

	return canFix && ways.includes("say") && finding.say !== undefined ? { say: finding.say } : {};
}

export function fixOf(review: Review, finding: Finding, rules: Rules): Fix | undefined {
	const number = choiceOf(review, finding, rules)?.fix;

	return number === undefined ? undefined : finding.fixes[number];
}

export function open({ findings }: Review): Finding[] {
	return findings.filter((finding) => finding.settled === undefined);
}

export function undecided(review: Review, rules: Rules): Finding[] {
	return open(review).filter((finding) => choiceOf(review, finding, rules) === undefined);
}

/** The open findings that get a fix once people press the button. */
export function toFix(review: Review, rules: Rules): Finding[] {
	return open(review).filter((finding) => fixOf(review, finding, rules) !== undefined);
}

/** The open findings that get a comment or a reply once people press the button. */
export function toSay(review: Review, rules: Rules): Finding[] {
	return open(review).filter((finding) => choiceOf(review, finding, rules)?.say !== undefined);
}

/** The open findings that are worth a fix or a word as things stand, those a person must decide on first. */
export function worthFixing(review: Review, rules: Rules): Finding[] {
	return [...undecided(review, rules), ...toFix(review, rules), ...toSay(review, rules)];
}

export function underWay({ findings }: Review): Finding[] {
	return findings.filter((finding) => finding.settled === "fix" && finding.outcome === undefined);
}

export function fixedIn({ findings }: Review): Finding[] {
	return findings.filter((finding) => finding.outcome !== undefined);
}

/** The lines that fixing `findings` was said to add. */
export function saidLines(findings: readonly Finding[]): number {
	return sum(findings.map((finding) => finding.fixes[finding.choice?.fix ?? 0]?.lines ?? 0));
}

export function realLines(findings: readonly Finding[]): number {
	return sum(findings.map(({ outcome }) => outcome?.lines ?? 0));
}

export function isFarOff(finding: Finding): boolean {
	const said = saidLines([finding]);
	const real = realLines([finding]);

	return real > said * FAR_OFF && real > said + FAR_OFF_LINES;
}

/** After a second look: whether nothing it found is worth a fix. */
export function isTimeToStop(review: Review, rules: Rules): boolean {
	return (
		review.round > 1 &&
		review.pull === undefined &&
		underWay(review).length === 0 &&
		open(review).every((finding) => finding.leave !== undefined && (finding.risk === undefined || !rules.ask))
	);
}

export function sum(numbers: readonly number[]): number {
	return numbers.reduce((all, each) => all + each, 0);
}

function found({ findings }: Review, id: string): Finding {
	const finding = findings.find((each) => each.id === id);

	if (finding === undefined) {
		throw invalid("args", `The review has no finding "${id}".`);
	}

	return finding;
}

function replaced(review: Review, finding: Finding): Review {
	return { ...review, findings: review.findings.map((each) => (each.id === finding.id ? finding : each)) };
}
