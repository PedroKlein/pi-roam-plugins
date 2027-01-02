// What the conversation keeps of a review: a card with what is worth fixing, and a quiet line for each fix.
import { Button } from "@earendil-works/elanor-react";
import { agentTool, checkValue, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ErrorLine, useThing } from "@earendil-works/pi-roam/v1/web";
import { type ItemCall, toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { type Review, type ReviewId, ReviewKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { type HeldReview, REVIEW_READ, useActs } from "./acts.ts";
import styles from "./findings.module.css";
import { FlagIcon } from "./icons.tsx";
import { Lines, Quiet, useOpenReview } from "./parts.tsx";
import {
	answersComments,
	fixedIn,
	fixOf,
	open,
	realLines,
	sum,
	toFix,
	toPost,
	toSay,
	underWay,
	worthFixing,
} from "./review.ts";
import { Told } from "./told.ts";
import { useWords, type Words } from "./words.ts";

const SHOWN = 4;

export function findingsToolCards(self: FacetSelf): void {
	const words = (
		done: "callStarted" | "callReported" | "callFixed" | "callRead",
		running: "callStarting" | "callReporting" | "callFixing" | "callReading",
	) => ({
		describe: () => ({ kind: "tool", verb: messages.message(done) }) as const,
		running: () => ({ kind: "tool", verb: messages.message(running) }) as const,
	});

	const moment = { standalone: true, item: Moment } as const;
	toolCard(self, agentTool(ReviewKind.name, "start"), words("callStarted", "callStarting"));
	toolCard(self, agentTool(ReviewKind.name, "report"), { ...words("callReported", "callReporting"), ...moment });
	toolCard(self, agentTool(ReviewKind.name, "fixed"), { ...words("callFixed", "callFixing"), ...moment });
	toolCard(self, agentTool(ReviewKind.name, "read"), words("callRead", "callReading"));
}

function Moment({ call }: { readonly call: ItemCall }): ReactNode {
	const t = useWords();
	const told = toldBy(call);

	if (told === undefined) {
		return null;
	}

	return told.kind === "fixed" ? (
		<div className={styles["moment"]} data-findings-moment="fixed">
			<span aria-hidden="true" className={styles["mark"]} data-done="true">
				<CheckIcon />
			</span>
			<span className={styles["grow"]}>{t("fixedLine", told.title)}</span>
			<Lines lines={told.lines} />
		</div>
	) : (
		<OfReview call={call} review={told.review} round={told.round} />
	);
}

/** What the call did: its kept subject, else its answer while its script still runs. */
function toldBy({ subject, output }: ItemCall): Told | undefined {
	let said: unknown = subject?.["told"];

	if (said === undefined && output !== undefined) {
		try {
			said = (JSON.parse(output) as { told?: unknown }).told;
		} catch {
			return undefined;
		}
	}

	return checkValue(Told, said) === undefined ? (said as Told) : undefined;
}

interface OfReviewProps {
	readonly call: ItemCall;
	readonly review: ReviewId;
	readonly round: number;
}

function OfReview({ call, review, round }: OfReviewProps): ReactNode {
	const t = useWords();
	const hold = useThing(ReviewKind, call.session, review, REVIEW_READ);

	if (hold.kind === "loading") {
		return null;
	}

	if (hold.kind !== "ready") {
		return (
			<div className={styles["card"]} data-findings-card="">
				<Quiet>{t("notAvailable")}</Quiet>
			</div>
		);
	}

	return <Card held={hold.held} review={review} round={round} session={call.session} />;
}

interface CardProps extends Omit<OfReviewProps, "call"> {
	readonly held: HeldReview;
	readonly session: ItemCall["session"];
}

function Card({ held, session, review: id, round }: CardProps): ReactNode {
	const t = useWords();
	const acts = useActs(session);
	const openReview = useOpenReview(session, id);
	const { review, memory } = held.data;
	const { rules } = memory;
	const isCut = review.mode === "cut";
	const decide = held.can.decide;
	const isNow = round === review.round;
	const fixes = isNow ? toFix(review, rules) : [];
	const worth = isNow ? worthFixing(review, rules) : [];
	const shown = worth.slice(0, SHOWN);
	const more = isNow ? open(review).length - shown.length : 0;
	const total = sum(fixes.map((finding) => fixOf(review, finding, rules)?.lines ?? 0));

	return (
		<section aria-label={t("findings")} className={styles["card"]} data-findings-card="">
			<div className={styles["cardHead"]}>
				<span aria-hidden="true" className={styles["flag"]}>
					<FlagIcon />
				</span>
				<b className={styles["grow"]}>{headOf(held, round, t)}</b>
				{fixes.length === 0 ? null : <Lines lines={total} />}
			</div>
			{shown.map((finding) => (
				<div className={styles["cardRow"]} key={finding.id}>
					<span className={styles["grow"]}>{finding.title}</span>
					{toSay(review, rules).includes(finding) ? null : (
						<Lines lines={(fixOf(review, finding, rules) ?? finding.fixes[0])?.lines ?? 0} />
					)}
				</div>
			))}
			<div className={styles["cardFoot"]}>
				<span className={styles["grow"]}>
					{more > 0 ? <Quiet>{moreOf(held, shown.length, more, t)}</Quiet> : null}
				</span>
				<Button data-findings-open="" hierarchy="tertiary" onClick={openReview}>
					{t(review.findings.length === 0 ? "open" : "seeAll")}
				</Button>
				{decide === undefined || fixes.length === 0 || fixes.length < worth.length ? null : (
					<Button
						data-findings-card-go=""
						onClick={() => {
							acts.settle(decide, review);
						}}
						pending={acts.pending}
					>
						{t(isCut ? "removeCount" : "fixCount", fixes.length)}
					</Button>
				)}
			</div>
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
		</section>
	);
}

export function headOf({ data: { review, memory } }: HeldReview, round: number, t: Words): string {
	const found = review.findings.filter((finding) => finding.round === round);
	const isCut = review.mode === "cut";

	if (found.length === 0) {
		return t(isCut ? "nothingToCut" : "nothing");
	}

	if (round < review.round || open(review).length === 0) {
		const fixed = found.filter(({ settled }) => settled === "fix").length;

		return t("finished", fixed, found.length - fixed);
	}

	const worth = worthFixing(review, memory.rules).length;

	if (review.pull?.mine === false) {
		return t("worthComment", found.length, worth);
	}

	if (answersComments(review)) {
		return t("commentsWorth", found.length, found.filter(({ leave }) => leave === undefined).length);
	}

	return isCut ? t("canGo", worth) : t("worthFixing", found.length, worth);
}

/** What the card's other findings are: ones the agent would leave, or simply more of the same. */
function moreOf({ data: { review, memory } }: HeldReview, shown: number, more: number, t: Words): string {
	if (shown < worthFixing(review, memory.rules).length) {
		return t("moreOfThem", more);
	}

	if (review.mode === "cut") {
		return t("moreKept", more);
	}

	return shown === 0 ? t("allLeft") : t("moreLeft", more);
}

/** Where a review stands, in a few words, with the lines that go with them. */
export function standingOf(
	{ review, memory }: HeldReview["data"],
	t: Words,
): { readonly said: string; readonly lines?: string } {
	const waiting = open(review);
	const fixes = toFix(review, memory.rules);

	if (!review.told) {
		return { said: t("looking") };
	}

	if (waiting.length > 0) {
		const worth = worthFixing(review, memory.rules).length;

		if (review.round > 1 && worth === 0) {
			return { said: t("secondNothing"), lines: t("lines", realLines(fixedIn(review))) };
		}

		if (review.pull?.mine === false) {
			return { said: t("toComment", waiting.length, worth), lines: t("pullNumber", review.pull.number) };
		}

		const lines = sum(fixes.map((finding) => fixOf(review, finding, memory.rules)?.lines ?? 0));

		return {
			said: toFixOf(review, waiting.length, worth, fixes.length, t),
			...(fixes.length === 0 ? {} : { lines: t("aboutLines", lines) }),
		};
	}

	const busy = underWay(review);
	const done = fixedIn(review);
	const late = toPost(review).length;

	if (busy.length === 0 && late > 0) {
		return { said: t("repliesWait", late) };
	}

	return busy.length > 0
		? { said: t("fixesUnderWay", busy.length) }
		: { said: t("allFixed", done.length), lines: t("lines", realLines(done)) };
}

function toFixOf({ mode, pull }: Review, count: number, worth: number, fixes: number, t: Words): string {
	if (mode === "cut") {
		return t("canGo", worth);
	}

	return pull !== undefined && pull.comments.length > 0 ? t("commentsToFix", count, fixes) : t("toFix", count, worth);
}
