// What came out of a run, in the Inbox of the person it ran as.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button, ButtonLink } from "@earendil-works/elanor-react";
import { type RequestFormProps, useLinks } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Result } from "../contract.ts";
import styles from "./routines.module.css";
import { dollars, stateWords, useWords } from "./words.ts";

const MINUTE = 60_000;

export function ResultForm(props: RequestFormProps<Result, "seen">): ReactNode {
	const { input, canAnswer, pending, status } = props;
	const t = useWords();
	const links = useLinks();
	const { state, report, values, session, routine, workedMs, cost } = input;
	const spent = `${t("minutes", Math.round(workedMs / MINUTE))}, ${dollars(cost)}`;

	return (
		<div className={styles["form"]} data-routine-result={state}>
			{report === "" ? null : (
				<div className={styles["report"]}>
					<Markdown text={report} />
				</div>
			)}
			<p className={styles["quiet"]}>
				{[stateWords(state, t), ...values.map(({ label, value }) => `${label}: ${value}`), spent].join(". ")}
			</p>
			<div className={styles["actions"]}>
				{status === "open" ? (
					<Button
						data-routine-seen=""
						disabled={!canAnswer}
						onClick={() => void props.answer("seen")}
						pending={pending}
					>
						{t("gotIt")}
					</Button>
				) : null}
				<ButtonLink hierarchy="tertiary" href={links.href({ kind: "workspace", workspace: session ?? routine })}>
					{session === null ? t("openIt") : t("openRun")}
				</ButtonLink>
			</div>
		</div>
	);
}
