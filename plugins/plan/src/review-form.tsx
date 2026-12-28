// Where a script waits for a person: Go on, or Send back with what to change. In the Inbox, in the conversation and in
// the plan's pane.
import { Button, Notice, Stack, TextArea } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import type { RequestFormProps } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import type { ReviewAnswer, ReviewAsk } from "../contract.ts";
import styles from "./plan.module.css";
import { useWords } from "./words.ts";

/** What was typed so far: Pi Roam drops a form's draft when the page leaves it. Gone with a reload. */
const drafts = new Map<RequestId, string>();

export function ReviewForm(props: RequestFormProps<ReviewAsk, ReviewAnswer>): ReactNode {
	const { request, input, canAnswer, refreshing, pending, failed } = props;
	const t = useWords();

	if (!canAnswer && !refreshing) {
		return null;
	}

	return (
		<Stack align="stretch" data-plan-review="" gap="medium">
			<span className={styles["quiet"]}>{t("scriptWaits")}</span>
			{input.about === undefined ? null : <p className={styles["ask"]}>{input.about}</p>}
			<p className={`${styles["ask"] ?? ""} ${styles["quiet"] ?? ""}`}>
				{input.next.length === 0 ? t("ifSentBack") : t("ifGoOn", input.next.join(", "))}
			</p>
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<ReviewFields
				disabled={!canAnswer}
				onAnswer={(answer) => void props.answer(answer)}
				pending={pending}
				request={request}
			/>
		</Stack>
	);
}

interface ReviewFieldsProps {
	readonly request: RequestId;
	readonly disabled?: boolean;
	readonly pending: boolean;
	readonly onAnswer: (answer: ReviewAnswer) => unknown;
}

export function ReviewFields({ request, disabled = false, pending, onAnswer }: ReviewFieldsProps): ReactNode {
	const t = useWords();
	const field = useId();
	const [said, setSaid] = useState(drafts.get(request) ?? "");
	const words = said.trim();

	const answer = (go: boolean) => {
		onAnswer(words === "" ? { go } : { go, said: words });
	};

	return (
		<>
			<div className={styles["askField"]}>
				<label className={styles["quiet"]} htmlFor={field}>
					{t("whatToChange")}
				</label>
				<TextArea
					data-plan-change=""
					disabled={pending}
					id={field}
					maxLength={2000}
					onValueChange={(next) => {
						drafts.set(request, next);
						setSaid(next);
					}}
					rows={2}
					value={said}
				/>
			</div>
			<div className={styles["reviewActions"]}>
				<Button
					data-plan-back=""
					disabled={disabled || pending || words === ""}
					hierarchy="secondary"
					onClick={() => {
						answer(false);
					}}
				>
					{t("sendBack")}
				</Button>
				<Button
					data-plan-go=""
					disabled={disabled}
					onClick={() => {
						answer(true);
					}}
					pending={pending}
				>
					{t("goOn")}
				</Button>
			</div>
		</>
	);
}
