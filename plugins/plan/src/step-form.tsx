// A person's step as the Inbox asks for it, and shorter in the conversation, where the plan stands beside it.
import { Button, Input, Notice, Stack } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import type { RequestFormProps } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId } from "react";
import type { StepAnswer, StepAsk } from "../contract.ts";
import styles from "./plan.module.css";
import { useWords } from "./words.ts";

/** What was typed so far: Pi Roam drops a form's draft when the page leaves it. Gone with a reload. */
const drafts = new Map<RequestId, StepAnswer>();

export function StepForm(props: RequestFormProps<StepAsk, StepAnswer>): ReactNode {
	const { request, input, canAnswer, refreshing, pending, failed, compact } = props;
	const t = useWords();
	const field = useId();

	if (!canAnswer && !refreshing) {
		return null;
	}

	const said = (props.draft ?? drafts.get(request))?.said ?? "";

	const answer = (did: boolean) => {
		const words = said.trim();
		void props.answer(words === "" ? { did } : { did, said: words });
	};

	return (
		<Stack align="stretch" data-plan-ask="" gap="medium">
			{input.detail === undefined ? null : <p className={styles["ask"]}>{input.detail}</p>}
			{compact || input.doneWhen === undefined ? null : (
				<p className={styles["ask"]}>{`${t("doneWhen")}: ${input.doneWhen}`}</p>
			)}
			{compact || input.holds.length === 0 ? null : (
				<p className={`${styles["ask"] ?? ""} ${styles["quiet"] ?? ""}`}>{t("holdsUp", input.holds.join(", "))}</p>
			)}
			{compact ? null : (
				<div className={styles["askField"]}>
					<label className={styles["quiet"]} htmlFor={field}>
						{t("answerLabel")}
					</label>
					<Input
						data-plan-said=""
						disabled={pending}
						id={field}
						maxLength={2000}
						onValueChange={(next) => {
							const draft = { did: true, said: next };
							drafts.set(request, draft);
							props.setDraft(draft);
						}}
						value={said}
					/>
				</div>
			)}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<div className={styles["askActions"]}>
				<Button
					data-plan-cannot=""
					disabled={!canAnswer || pending}
					hierarchy="tertiary"
					onClick={() => {
						answer(false);
					}}
				>
					{t("cannot")}
				</Button>
				<Button
					data-plan-did=""
					disabled={!canAnswer}
					onClick={() => {
						answer(true);
					}}
					pending={pending}
				>
					{t("done")}
				</Button>
			</div>
		</Stack>
	);
}
