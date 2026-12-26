// The form of an agent's questions, the same in the conversation, the Inbox and the full sheet: one question at a time,
// and a review of all of them before several are sent.
import { Button, Notice, Stack, Tabs, TextArea } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import { type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { AskAnswer, AskInput } from "../contract.ts";
import { messages } from "../messages.ts";
import { answerProblem, isAnswered, settledRows } from "./answers.ts";
import { AnswerRows } from "./answers-card.tsx";
import styles from "./ask.module.css";
import { QuestionFields } from "./question-fields.tsx";

/** Forms being filled in: Pi Roam drops a form's draft when the page leaves it. Gone with a reload. */
const drafts = new Map<RequestId, AskAnswer>();

export function AskForm(props: RequestFormProps<AskInput, AskAnswer>): ReactNode {
	const { request, input, compact, status, mine, session, draft, canAnswer, refreshing, pending, failed } = props;
	const { questions, meanwhile, conversation } = input;
	const { t } = useMessages(messages);
	const [step, setStep] = useState(0);

	if (!canAnswer && !refreshing) {
		// In the conversation the answers stand right below, in their own card.
		return status === "resolved" && mine && !compact ? <AnswerRows {...settledRows(input, mine)} /> : null;
	}

	const answer: AskAnswer = draft ?? drafts.get(request) ?? { answers: questions.map(() => ({ picked: [] })) };

	const change = (next: AskAnswer) => {
		drafts.set(request, next);
		props.setDraft(next);
	};

	const several = questions.length > 1;
	const question = questions[step];
	const reviewing = question === undefined;
	const ready = canAnswer && !pending && answerProblem(questions, answer) === undefined;

	return (
		<Stack align="stretch" className={styles["form"]} data-ask-form="" gap="medium">
			{meanwhile === undefined ? null : <span className={styles["quiet"]}>{t("meanwhile", meanwhile)}</span>}
			{several ? (
				<Tabs.Root
					onValueChange={(next) => {
						setStep(Number(next));
					}}
					value={step}
				>
					<Tabs.List aria-label={t("questions")} className={styles["tabs"]}>
						{questions.map(({ label }, index) => (
							<Tabs.Tab data-ask-tab={index} key={label} value={index}>
								{isAnswered(answer.answers[index] ?? { picked: [] }) ? `${label} ✓` : label}
							</Tabs.Tab>
						))}
						<Tabs.Tab data-ask-tab="review" value={questions.length}>
							{t("review")}
						</Tabs.Tab>
						<Tabs.Indicator />
					</Tabs.List>
				</Tabs.Root>
			) : null}
			{reviewing ? (
				<AnswerRows {...settledRows(input, { answers: answer.answers })} />
			) : (
				<QuestionFields
					answer={answer.answers[step] ?? { picked: [] }}
					conversation={conversation}
					disabled={pending}
					key={step}
					onChange={(next) => {
						change({ ...answer, answers: answer.answers.with(step, next) });
					}}
					question={question}
					session={session}
					titled={several}
				/>
			)}
			{reviewing || !several ? (
				<TextArea
					aria-label={t("overallNote")}
					data-ask-note=""
					disabled={pending}
					onValueChange={(note) => {
						change({ ...answer, note });
					}}
					placeholder={t("overallNote")}
					rows={1}
					value={answer.note ?? ""}
				/>
			) : null}
			{failed ? (
				<Notice.Root live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title role="alert">{t("sendFailed")}</Notice.Title>
				</Notice.Root>
			) : null}
			<div className={styles["actions"]}>
				<Button
					data-ask-decide=""
					disabled={pending || !canAnswer}
					hierarchy="tertiary"
					onClick={() => void props.decline()}
				>
					{t("decide")}
				</Button>
				{step > 0 ? (
					<Button
						hierarchy="secondary"
						onClick={() => {
							setStep(step - 1);
						}}
					>
						{t("back")}
					</Button>
				) : null}
				{several && !reviewing ? (
					<Button
						data-ask-next=""
						onClick={() => {
							setStep(step + 1);
						}}
					>
						{t("next")}
					</Button>
				) : (
					<Button data-ask-send="" disabled={!ready} onClick={() => void props.answer(answer)} pending={pending}>
						{t(several ? "sendAll" : "send")}
					</Button>
				)}
			</div>
		</Stack>
	);
}
