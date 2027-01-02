// Small parts that the pane, the card and the repo's page share.
import { TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useLinks } from "@earendil-works/pi-roam/v1/web";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useId, useState } from "react";
import type { Choice, Finding, Review, ReviewId } from "../contract.ts";
import styles from "./findings.module.css";
import { commentOf, type Way, waysOf, wordsFor } from "./review.ts";
import { useWords } from "./words.ts";

export function Lines({ lines, strong = false }: { readonly lines: number; readonly strong?: boolean }): ReactNode {
	const t = useWords();

	return (
		<span className={styles["lines"]} data-strong={strong}>
			{t("lines", lines)}
		</span>
	);
}

export function Quiet({ children }: { readonly children: ReactNode }): ReactNode {
	return <span className={styles["quiet"]}>{children}</span>;
}

interface SectionProps {
	readonly title: string;
	readonly end?: ReactNode;
	readonly children: ReactNode;
}

export function Section({ title, end, children }: SectionProps): ReactNode {
	return (
		<section className={styles["section"]}>
			<div className={styles["sectionHead"]}>
				<h3>{title}</h3>
				{end}
			</div>
			{children}
		</section>
	);
}

interface PickProps {
	readonly review: Review;
	readonly finding: Finding;
	/** Undefined while nobody chose. */
	readonly picked: Way | undefined;
	/** Undefined for a reader who may not choose. */
	readonly choose: ((choice: Choice) => void) | undefined;
}

export function Pick({ review, finding, picked, choose }: PickProps): ReactNode {
	const t = useWords();
	const isCut = review.mode === "cut";

	const labels = {
		fix: t(isCut ? "remove" : "fix"),
		say: t(review.pull?.mine === true ? "reply" : "comment"),
		leave: t(isCut ? "keep" : "leave"),
	};

	const choices: Record<Way, Choice> = { fix: { fix: 0 }, say: { say: wordsFor(review, finding) }, leave: {} };

	return (
		<fieldset aria-label={t("choiceFor", finding.title)} className={styles["pick"]} disabled={choose === undefined}>
			{waysOf(review, finding).map((way) => (
				<button
					aria-pressed={picked === way}
					data-findings-pick={way}
					key={way}
					onClick={() => {
						// Pressed again it would forget the larger fix, the words or the reason chosen for it.
						if (picked !== way) {
							choose?.(choices[way]);
						}
					}}
					type="button"
				>
					{labels[way]}
				</button>
			))}
		</fieldset>
	);
}

const ROWS_MAX = 10;
const ROW_LETTERS = 45;

interface SayProps {
	readonly review: Review;
	readonly finding: Finding;
	readonly words: string;
	readonly save: (words: string) => void;
}

/** What goes to GitHub about `finding`, to change before it does. */
export function Say({ review, finding, words, save }: SayProps): ReactNode {
	const t = useWords();
	const field = useId();
	const [text, setText] = useState(words);
	const { file, line, comment } = finding;
	const label = file === undefined || line === undefined ? t("postedOnPull") : t("postedOnLine");

	return (
		<div className={styles["say"]}>
			<label className={styles["quiet"]} htmlFor={field}>
				{review.pull?.mine === true ? t("replyTo", commentOf(review, comment)?.by ?? "") : label}
			</label>
			<TextArea
				data-findings-say={finding.id}
				id={field}
				maxLength={4000}
				onBlur={() => {
					if (text !== words) {
						save(text);
					}
				}}
				onValueChange={setText}
				rows={Math.min(ROWS_MAX, Math.max(2, Math.ceil(text.length / ROW_LETTERS)))}
				value={text}
			/>
		</div>
	);
}

export function useOpenReview(session: SessionId, review: ReviewId): () => void {
	const side = useSessionSide();
	const links = useLinks();

	return () => {
		if (side === undefined) {
			links.open({ kind: "thing", workspace: session, thing: review });
		} else {
			side.open(review);
		}
	};
}
