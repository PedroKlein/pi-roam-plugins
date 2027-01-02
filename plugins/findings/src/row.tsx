// A finding's row while people still choose: what it is, and what becomes of it.
import type { ReactNode } from "react";
import type { Choice, Finding, Memory } from "../contract.ts";
import type { Acts, HeldReview } from "./acts.ts";
import styles from "./findings.module.css";
import { Lines, Pick, Quiet, Say } from "./parts.tsx";
import { choiceOf, commentOf, wayOf, wordsFor } from "./review.ts";
import { useWords } from "./words.ts";

export interface PaneProps {
	readonly held: HeldReview;
	readonly acts: Acts;
}

interface OpenRowProps extends PaneProps {
	readonly finding: Finding;
	readonly openOne: (id: string) => void;
}

export function OpenRow({ held, acts, finding, openOne }: OpenRowProps): ReactNode {
	const t = useWords();
	const { review, memory } = held.data;
	const { id, who, breaks, leave, risk, from } = finding;
	const choice = choiceOf(review, finding, memory.rules);
	const fix = finding.fixes[choice?.fix ?? 0];
	const said = commentOf(review, finding.comment);
	const minor = said === undefined && (isMinor(finding, memory) || review.round > 1);
	const cause = review.findings.find((each) => each.id === from);
	const decide = held.can.decide;
	const way = choice === undefined ? undefined : wayOf(choice);
	const isTheirs = review.pull?.mine === false;
	const words = finding.choice?.say ?? wordsFor(review, finding);

	const choose =
		decide === undefined
			? undefined
			: (picked: Choice) => {
					acts.choose(decide, id, picked);
				};

	const shortOf = (): string => {
		if (cause !== undefined) {
			return t("fromFix", cause.title);
		}

		return isTheirs && leave === undefined && finding.file !== undefined
			? t("place", finding.file, finding.line)
			: (leave ?? breaks);
	};

	return (
		<li
			className={styles["row"]}
			data-findings-row={id}
			data-inline={minor || review.mode === "cut"}
			data-minor={minor}
		>
			<div className={styles["rowWords"]}>
				<Title finding={finding} openOne={openOne} />
				{risk === undefined ? null : (
					<span className={styles["risk"]}>
						{t(({ security: "riskSecurity", data: "riskData", undo: "riskUndo" } as const)[risk])}
					</span>
				)}
				{said === undefined ? null : (
					<span className={styles["said"]}>
						<b>{`${said.by}:`}</b> {said.text}
					</span>
				)}
				{minor || said !== undefined || isTheirs ? (
					<Quiet>{shortOf()}</Quiet>
				) : (
					<>
						{who === undefined ? null : <span>{who}</span>}
						<Quiet>{breaks}</Quiet>
						{leave === undefined ? null : <Quiet>{t("wouldLeave", leave)}</Quiet>}
						{finding.proof === undefined && review.mode !== "cut" ? <Quiet>{t("guess")}</Quiet> : null}
					</>
				)}
			</div>
			<div className={styles["rowEnd"]}>
				<Pick choose={choose} finding={finding} picked={way} review={review} />
				{fix === undefined || isTheirs || way === "say" ? null : (
					<Lines lines={fix.lines} strong={review.mode === "cut"} />
				)}
			</div>
			{way !== "say" || choose === undefined ? null : (
				<Say
					finding={finding}
					review={review}
					save={(say) => {
						choose({ say });
					}}
					words={words}
				/>
			)}
		</li>
	);
}

export interface RowProps {
	readonly finding: Finding;
	readonly openOne: (id: string) => void;
}

export function Title({ finding: { id, title }, openOne }: RowProps): ReactNode {
	return (
		<button
			className={styles["title"]}
			onClick={() => {
				openOne(id);
			}}
			type="button"
		>
			{title}
		</button>
	);
}

/** Whether the agent would leave it, so it stands below, in short. A choice doesn't move it. */
export function isMinor({ leave, risk }: Finding, { rules }: Memory): boolean {
	return leave !== undefined && (risk === undefined || !rules.ask);
}
