// The form of an agent's questions, the same in the conversation, the Inbox and the full sheet: one question at a time,
// under steps that show each one's answer.
import { Button, Notice, Stack, Tabs } from "@earendil-works/elanor-react";
import type { RequestId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { AskAnswer, AskInput } from "../contract.ts";
import { messages } from "../messages.ts";
import { answerProblem, settledRows } from "./answers.ts";
import { AnswerRows } from "./answers-card.tsx";
import styles from "./ask.module.css";
import { QuestionFields } from "./question-fields.tsx";
import { Voted, VoteLine } from "./voted.tsx";
import { voteOf } from "./votes.ts";
import { useWaitingForm } from "./waiting-forms.ts";

/** Forms being filled in: Pi Roam drops a form's draft when the page leaves it. Gone with a reload. */
const drafts = new Map<RequestId, AskAnswer>();

export function AskForm(props: RequestFormProps<AskInput, AskAnswer>): ReactNode {
	const { request, input, compact, status, mine, session, draft, canAnswer, refreshing, pending, failed } = props;
	const { questions, meanwhile, conversation } = input;
	const { t } = useMessages(messages);
	const [step, setStep] = useState(0);
	const [again, setAgain] = useState(false);
	const vote = voteOf(input);
	const voted = vote !== undefined && mine !== undefined;

	const form = useWaitingForm(request, {
		waits: compact && canAnswer && !voted,
		session,
		conversation,
		questions: questions.length,
	});

	if (!canAnswer && !refreshing) {
		// In the conversation the answers stand right below, in their own card.
		return status === "resolved" && mine && !compact ? <AnswerRows rows={settledRows(input, mine)} /> : null;
	}

	if (voted && !again) {
		return (
			<Voted
				{...props}
				onChange={() => {
					setAgain(true);
				}}
			/>
		);
	}

	const answer: AskAnswer = draft ?? drafts.get(request) ?? mine ?? { answers: questions.map(() => ({ picked: [] })) };

	const change = (next: AskAnswer) => {
		drafts.set(request, next);
		props.setDraft(next);
	};

	const done = () => {
		setAgain(false);
	};

	const several = questions.length > 1;
	const send = several ? "sendAll" : "send";
	const rows = settledRows(input, answer);
	const open = rows.filter((row) => row.answer === undefined).length;
	const sends = open === 0 || step === questions.length - 1;
	const question = questions[step];

	return (
		<Stack align="stretch" className={styles["form"]} data-ask-form="" gap="medium" ref={form}>
			{meanwhile === undefined ? null : <span className={styles["quiet"]}>{t("meanwhile", meanwhile)}</span>}
			{vote === undefined ? null : <VoteLine decide={vote} progress={props.progress} />}
			{several ? (
				<Tabs.Root
					onValueChange={(next) => {
						setStep(Number(next));
					}}
					value={step}
				>
					<Tabs.List aria-label={t("questions")} className={styles["steps"]}>
						{rows.map((row, index) => (
							<Tabs.Tab
								className={styles["step"]}
								data-answered={row.answer !== undefined}
								data-ask-step={index}
								key={row.label}
								value={index}
							>
								<span className={styles["stepLabel"]}>
									{row.label}
									{row.answer === undefined ? null : <CheckIcon />}
								</span>
								<span className={styles["stepAnswer"]}>{row.answer ?? t("notAnswered")}</span>
							</Tabs.Tab>
						))}
					</Tabs.List>
				</Tabs.Root>
			) : null}
			{question === undefined ? null : (
				<QuestionFields
					answer={answer.answers[step] ?? { picked: [] }}
					conversation={conversation}
					disabled={pending}
					key={step}
					onChange={(next) => {
						change({ answers: answer.answers.with(step, next) });
					}}
					question={question}
					request={request}
					session={session}
					titled={several}
				/>
			)}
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
					onClick={() => void props.decline().then(done)}
				>
					{t(vote === undefined ? "decide" : "skipVote")}
				</Button>
				{several && sends && open > 0 ? <span className={styles["quiet"]}>{t("open", open)}</span> : null}
				{sends ? (
					<Button
						data-ask-send=""
						disabled={!canAnswer || pending || answerProblem(questions, answer) !== undefined}
						onClick={() => void props.answer(answer).then(done)}
						pending={pending}
					>
						{t(vote === undefined ? send : "sendVote")}
					</Button>
				) : (
					<Button
						data-ask-next=""
						onClick={() => {
							setStep(step + 1);
						}}
					>
						{t("next")}
					</Button>
				)}
			</div>
		</Stack>
	);
}
