// The form of an agent's questions, the same in the conversation, the Inbox and the full sheet: one question at a time,
// under steps that show each one's answer.
import { Button, Notice, Stack, Tabs } from "@earendil-works/elanor-react";
import { CheckIcon, type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { AskAnswer, AskInput } from "../contract.ts";
import { messages } from "../messages.ts";
import { answerProblem, emptyAnswer, settledRows } from "./answers.ts";
import { AnswerRows } from "./answers-card.tsx";
import styles from "./ask.module.css";
import { fill, useFilling } from "./filling.ts";
import { QuestionFields } from "./question-fields.tsx";
import { useDetails } from "./use-details.tsx";
import { Voted, VoteLine } from "./voted.tsx";
import { voteOf } from "./votes.ts";
import { useWaitingForm } from "./waiting-forms.ts";

export function AskForm(props: RequestFormProps<AskInput, AskAnswer>): ReactNode {
	const { request, input, compact, status, mine, session, canAnswer, refreshing, pending, failed } = props;
	const { questions, meanwhile, conversation } = input;
	const { t } = useMessages(messages);
	const [step, setStep] = useState(0);
	const filling = useFilling(request);
	const details = useDetails(props);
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

	if (voted && filling.again !== true) {
		return (
			<Voted
				{...props}
				onChange={() => {
					fill(request, { again: true });
				}}
			/>
		);
	}

	const answer: AskAnswer = filling.answer ?? mine ?? emptyAnswer(input);

	const change = (next: AskAnswer) => {
		fill(request, { answer: next });
		props.setDraft(next);
	};

	const done = () => {
		fill(request, { again: false });
	};

	const go = (next: number) => {
		const [picked] = answer.answers[next]?.picked ?? [];
		setStep(next);
		details.follow(next, picked);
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
						go(Number(next));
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
					details={details}
					disabled={pending}
					index={step}
					key={step}
					onChange={(next) => {
						const before = answer.answers[step]?.picked ?? [];
						const added = next.picked.find((label) => !before.includes(label));

						if (added !== undefined) {
							details.follow(step, added);
						}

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
							go(step + 1);
						}}
					>
						{t("next")}
					</Button>
				)}
			</div>
			{details.sheet}
		</Stack>
	);
}
