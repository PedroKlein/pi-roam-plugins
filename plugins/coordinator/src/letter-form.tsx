// The card of a message to another coordinator: its text to change, who reads it there, and whether it leaves.
import { Button, Notice, TextArea } from "@earendil-works/elanor-react";
import { type RequestFormProps, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Letter, LetterAnswer, Reader } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";

export function LetterForm(props: RequestFormProps<Letter, LetterAnswer>): ReactNode {
	const { input, canAnswer, refreshing, pending, failed } = props;
	const { t } = useMessages(messages);
	const me = useMe();

	if (!canAnswer && !refreshing) {
		return null;
	}

	const { toName, fromName, readers, outsiders, answers } = input;
	const text = props.draft?.text ?? input.text;
	const title = t(answers === "" ? "messageTo" : "answerTo", toName);
	const warns = outsiders.length > 0;
	const alone = readers.length === 1 && me?.kind === "person" && readers[0]?.person === me.person;

	const named = (people: readonly Reader[]): string => {
		const names = people.map(({ name }) => name);
		const last = names.at(-1) ?? "";

		return names.length < 2 ? last : t("and", names.slice(0, -1).join(", "), last);
	};

	return (
		<div className={styles["letter"]} data-letter={warns ? "warns" : "open"}>
			<TextArea
				aria-label={title}
				disabled={pending}
				onChange={(event) => {
					props.setDraft({ text: event.target.value });
				}}
				rows={4}
				value={text}
			/>
			{warns ? (
				<p className={styles["warning"]}>
					<strong>{t("outsiders", named(outsiders), fromName)}</strong> {t("checkText", named(outsiders))}
				</p>
			) : (
				<p className={styles["quiet"]}>{alone ? t("onlyYou") : t("readers", named(readers))}</p>
			)}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<div className={styles["actions"]}>
				<Button
					data-letter-keep=""
					disabled={pending || !canAnswer}
					hierarchy="tertiary"
					onClick={() => void props.decline()}
				>
					{t("dontSend")}
				</Button>
				<Button
					data-letter-send=""
					disabled={!canAnswer || text.trim() === ""}
					onClick={() => void props.answer({ text })}
					pending={pending}
				>
					{t(warns ? "sendAnyway" : "send")}
				</Button>
			</div>
		</div>
	);
}
