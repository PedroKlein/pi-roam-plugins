// The question about a routine that paused itself: why, and what an Editor can do about it.
import { Button, ButtonLink, Notice } from "@earendil-works/elanor-react";
import { type RequestFormProps, useLinks } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { PausedWhy, Stop, StopAnswer } from "../contract.ts";
import styles from "./routines.module.css";
import { useWords, type Words } from "./words.ts";

/** Why a routine paused itself, in a line and a sentence. */
export const pausedWords = (
	why: PausedWhy,
	as: string,
	failures: number,
	t: Words,
): { readonly title: string; readonly text: string } =>
	why === "person"
		? { title: t("goneTitle", as), text: t("goneText", as) }
		: { title: t("failedTitle", failures), text: t("failedText") };

export function PausedForm(props: RequestFormProps<Stop, StopAnswer>): ReactNode {
	const { input, canAnswer, refreshing, pending, failed, status } = props;
	const t = useWords();
	const links = useLinks();
	const { title, text } = pausedWords(input.why, input.as, input.notes.length, t);
	const open = status === "open" && (canAnswer || refreshing);

	return (
		<div className={styles["form"]} data-routine-paused={input.why}>
			<b>{title}</b>
			<p className={styles["quiet"]}>{text}</p>
			{input.notes.length === 0 ? null : (
				<ul className={styles["notes"]}>
					{[...new Set(input.notes)].map((note) => (
						<li key={note}>{note}</li>
					))}
				</ul>
			)}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<div className={styles["actions"]}>
				{open ? (
					<>
						<Button
							data-routine-again=""
							disabled={!canAnswer}
							onClick={() => void props.answer("again")}
							pending={pending}
						>
							{input.why === "person" ? t("runAsMe") : t("tryAgain")}
						</Button>
						<Button
							disabled={!canAnswer || pending}
							hierarchy="secondary"
							onClick={() => void props.answer("off")}
						>
							{t("leaveOff")}
						</Button>
					</>
				) : null}
				<ButtonLink hierarchy="tertiary" href={links.href({ kind: "workspace", workspace: input.routine })}>
					{t("openIt")}
				</ButtonLink>
			</div>
		</div>
	);
}
