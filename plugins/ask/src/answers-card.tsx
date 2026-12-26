import { Card, Stack } from "@earendil-works/elanor-react";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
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

	const { status, rows, note } = entry.data;

	return (
		<Card className={styles["answers"]} data-ask-answers={status} padded={false}>
			{status === "resolved" ? (
				<AnswerRows note={note} rows={rows} />
			) : (
				<span className={styles["quiet"]}>{t(status === "declined" ? "leftToAgent" : "expired")}</span>
			)}
		</Card>
	);
}

export function AnswerRows({ rows, note }: Omit<Settled, "status">): ReactNode {
	const { t } = useMessages(messages);

	return (
		<Stack align="stretch" gap="small">
			{rows.map((row) => (
				<div className={styles["row"]} key={row.label}>
					<span className={styles["quiet"]}>{row.label}</span>
					{row.answer === undefined ? (
						<span className={styles["quiet"]}>{t("skipped")}</span>
					) : (
						<span className={styles["words"]}>{row.answer}</span>
					)}
					{row.notes.map((each) => (
						<span className={styles["rowNote"]} key={each.option}>
							{t("noteOn", each.option)}: {each.note}
						</span>
					))}
				</div>
			))}
			{note === undefined ? null : (
				<div className={styles["row"]}>
					<span className={styles["quiet"]}>{t("note")}</span>
					<span className={styles["words"]}>{note}</span>
				</div>
			)}
		</Stack>
	);
}
