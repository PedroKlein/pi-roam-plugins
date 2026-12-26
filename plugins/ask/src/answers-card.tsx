import { Card } from "@earendil-works/elanor-react";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { CheckIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { Settled } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";

export function AnswersCard({ entry }: EntryRendererProps<Settled>): ReactNode {
	const { t } = useMessages(messages);

	// An entry's data is only typed by its kind, never checked.
	if (checkValue(Settled, entry.data) !== undefined) {
		return null;
	}

	const { status, rows } = entry.data;

	return (
		<Card className={styles["answers"]} data-ask-answers={status} padded={false}>
			{status === "resolved" ? (
				<>
					<div className={styles["answered"]}>
						<CheckIcon />
						{t("answered")}
					</div>
					<AnswerRows rows={rows} />
				</>
			) : (
				<span className={styles["quiet"]}>{t(status === "declined" ? "leftToAgent" : "expired")}</span>
			)}
		</Card>
	);
}

export function AnswerRows({ rows }: Pick<Settled, "rows">): ReactNode {
	const { t } = useMessages(messages);

	return (
		<dl className={styles["rows"]}>
			{rows.map((row) => (
				<div className={styles["row"]} key={row.label}>
					<dt className={styles["quiet"]}>{row.label}</dt>
					<dd className={styles[row.answer === undefined ? "quiet" : "words"]}>
						{row.answer ?? t("skipped")}
						{row.notes.map((each) => (
							<span className={styles["rowNote"]} key={each.option}>
								{row.notes.length > 1 ? `${each.option}: ${each.note}` : each.note}
							</span>
						))}
					</dd>
				</div>
			))}
		</dl>
	);
}
