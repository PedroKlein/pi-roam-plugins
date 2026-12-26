import { Button, Checkbox, Chip, Radio, SelectionControlAndLabel, Stack, TextArea } from "@earendil-works/elanor-react";
import { type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { AskAnswer, AskInput, ExplainArgs } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";
import { ExplainPanel } from "./explain-panel.tsx";

type Question = AskInput["questions"][number];
type Answer = AskAnswer["answers"][number];

interface Props {
	readonly question: Question;
	readonly answer: Answer;
	readonly onChange: (answer: Answer) => void;
	readonly disabled: boolean;
	/** Whether the question's words stand here: a form of one question has them as its title. */
	readonly titled: boolean;
	readonly session: RequestFormProps<AskInput, AskAnswer>["session"];
	readonly conversation: AskInput["conversation"];
}

/** What is explained: the question, or the option of this label. */
interface Explained {
	readonly option: string | undefined;
}

export function QuestionFields(props: Props): ReactNode {
	const { question, answer, onChange, disabled, titled, session, conversation } = props;
	const { t } = useMessages(messages);
	const [explained, setExplained] = useState<Explained>();
	const { picked, custom = "" } = answer;
	const { type, options = [] } = question;

	const panel = (option: string | undefined) =>
		session !== undefined && explained !== undefined && explained.option === option ? (
			<ExplainPanel
				about={
					{ conversation, question, ...(option === undefined ? {} : { option }) } satisfies Partial<ExplainArgs>
				}
				onClose={() => {
					setExplained(undefined);
				}}
				session={session}
			/>
		) : null;

	const write = (text: string) => {
		onChange({ ...answer, custom: text, picked: type === "single" && text.trim() !== "" ? [] : picked });
	};

	const rows = options.map(({ label, description, recommended }) => (
		<Stack align="stretch" className={styles["option"]} data-ask-option={label} gap="xSmall" key={label}>
			<div className={styles["optionHead"]}>
				<SelectionControlAndLabel
					className={styles["optionLabel"]}
					control={
						type === "multi" ? (
							<Checkbox.Root value={label}>
								<Checkbox.Indicator />
							</Checkbox.Root>
						) : (
							<Radio.Root value={label}>
								<Radio.Indicator />
							</Radio.Root>
						)
					}
				>
					<span className={styles["optionTitle"]}>
						{label}
						{recommended === true ? (
							<Chip.Root density="compact" semantic="positive" variant="soft">
								<Chip.Label>{t("recommended")}</Chip.Label>
							</Chip.Root>
						) : null}
					</span>
					{description === undefined ? null : <span className={styles["description"]}>{description}</span>}
				</SelectionControlAndLabel>
				<Button
					aria-label={t("optionNoteOn", label)}
					data-ask-note-on={label}
					density="compact"
					disabled={disabled || answer.notes?.[label] !== undefined}
					hierarchy="tertiary"
					onClick={() => {
						onChange({ ...answer, notes: { ...answer.notes, [label]: "" } });
					}}
				>
					{t("note")}
				</Button>
				{session === undefined ? null : (
					<Button
						aria-label={t("explainOption", label)}
						data-ask-explain={label}
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							setExplained({ option: label });
						}}
					>
						{t("explain")}
					</Button>
				)}
			</div>
			{answer.notes?.[label] === undefined ? null : (
				<div className={styles["optionNote"]}>
					<TextArea
						aria-label={t("optionNoteOn", label)}
						autoFocus
						data-ask-option-note={label}
						disabled={disabled}
						onValueChange={(note) => {
							onChange({ ...answer, notes: { ...answer.notes, [label]: note } });
						}}
						placeholder={t("optionNote")}
						rows={1}
						value={answer.notes[label]}
					/>
				</div>
			)}
			{explained?.option === label ? <div className={styles["optionNote"]}>{panel(label)}</div> : null}
		</Stack>
	));

	return (
		<Stack align="stretch" gap="small">
			{titled ? <span className={styles["prompt"]}>{question.prompt}</span> : null}
			{question.context === undefined ? null : <span className={styles["description"]}>{question.context}</span>}
			{type === "single" ? (
				<Radio.Group
					aria-label={question.prompt}
					disabled={disabled}
					onValueChange={(label) => {
						onChange({ ...answer, picked: [String(label)], custom: "" });
					}}
					value={picked[0] ?? null}
				>
					<Stack align="stretch" gap="small">
						{rows}
					</Stack>
				</Radio.Group>
			) : null}
			{type === "multi" ? (
				<Checkbox.Group
					aria-label={question.prompt}
					disabled={disabled}
					onValueChange={(labels) => {
						onChange({
							...answer,
							picked: options.map(({ label }) => label).filter((label) => labels.includes(label)),
						});
					}}
					value={[...picked]}
				>
					<Stack align="stretch" gap="small">
						{rows}
					</Stack>
				</Checkbox.Group>
			) : null}
			<TextArea
				aria-label={t(type === "text" ? "yourAnswer" : "ownAnswer")}
				data-ask-custom=""
				disabled={disabled}
				onValueChange={write}
				placeholder={t(type === "text" ? "yourAnswer" : "ownAnswer")}
				rows={type === "text" ? 3 : 1}
				value={custom}
			/>
			{session === undefined ? null : (
				<Button
					className={styles["start"]}
					data-ask-explain=""
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setExplained({ option: undefined });
					}}
				>
					{t("explainQuestion")}
				</Button>
			)}
			{panel(undefined)}
		</Stack>
	);
}
