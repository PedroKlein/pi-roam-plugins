import { Card } from "@earendil-works/elanor-react";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { CheckIcon, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { Settled } from "../contract.ts";
import { messages } from "../messages.ts";
import { isVote } from "./answers.ts";
import styles from "./ask.module.css";

export function AnswersCard({ entry }: EntryRendererProps<Settled>): ReactNode {
	const { t } = useMessages(messages);
	const me = useMe();

	// An entry's data is only typed by its kind, never checked.
	if (checkValue(Settled, entry.data) !== undefined) {
		return null;
	}

	const { status, rows, by } = entry.data;
	const other = by === undefined || (me?.kind === "person" && me.person === by.person) ? undefined : by.name;
	const [only] = rows;

	const title = (): string => {
		if (!isVote(rows)) {
			return other === undefined ? t("answered") : t("answeredBy", other);
		}

		if (rows.length > 1 || only === undefined) {
			return t("voted");
		}

		return only.answer === undefined ? t("tie") : t("won", only.answer);
	};

	const left = other === undefined ? t("leftToAgent") : t("leftToAgentBy", other);

	return (
		<Card className={styles["answers"]} data-ask-answers={status} padded={false}>
			{status === "resolved" ? (
				<>
					<div className={styles["answered"]}>
						<CheckIcon />
						{title()}
					</div>
					<AnswerRows rows={rows} />
				</>
			) : (
				<span className={styles["quiet"]}>{status === "declined" ? left : t("expired")}</span>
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
					<dd className={styles[row.answer === undefined && row.picks === undefined ? "quiet" : "words"]}>
						{row.picks === undefined || row.picks.length === 0
							? (row.answer ?? t("skipped"))
							: row.picks.map((pick) => (
									<span className={styles["pick"]} key={pick.answer}>
										<span>{pick.answer}</span>
										<span className={styles["quiet"]}>{pick.by.join(", ")}</span>
									</span>
								))}
						{row.notes.map((each) => (
							<span className={styles["rowNote"]} key={`${each.option} ${each.by ?? ""}`}>
								{each.by === undefined ? "" : `${each.by}, `}
								{row.notes.length > 1 ? `${each.option}: ${each.note}` : each.note}
							</span>
						))}
					</dd>
				</div>
			))}
		</dl>
	);
}
