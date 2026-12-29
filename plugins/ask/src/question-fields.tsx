import {
	Button,
	Checkbox,
	Chip,
	IconButton,
	Radio,
	SelectionControlAndLabel,
	Stack,
	TextArea,
} from "@earendil-works/elanor-react";
import { InfoIcon, type RequestFormProps, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { AskAnswer, AskInput } from "../contract.ts";
import { messages } from "../messages.ts";
import { withPicked } from "./answers.ts";
import styles from "./ask.module.css";
import { Explanation } from "./explanation.tsx";
import { DetailsButton, type DetailsOpener } from "./use-details.tsx";

type Question = AskInput["questions"][number];
type Answer = AskAnswer["answers"][number];

interface Props {
	readonly request: RequestFormProps<AskInput, AskAnswer>["request"];
	readonly question: Question;
	/** Its place in the form. */
	readonly index: number;
	readonly details: DetailsOpener;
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
	const { request, question, index, details, answer, onChange, disabled, titled, session, conversation } = props;
	const { t } = useMessages(messages);
	const [explained, setExplained] = useState<Explained>();
	const { picked, custom = "", notes = {} } = answer;
	const { type, options = [] } = question;

	const pick = (labels: readonly string[]) => {
		onChange(withPicked(question, answer, labels));
	};

	const write = (text: string) => {
		onChange(type === "single" && text.trim() !== "" ? { picked: [], custom: text } : { ...answer, custom: text });
	};

	const rows = options.map(({ label, description, recommended }) => (
		<div className={styles["option"]} data-ask-option={label} data-picked={picked.includes(label)} key={label}>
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
					{description === undefined ? null : <span className={styles["quiet"]}>{description}</span>}
				</SelectionControlAndLabel>
				{session === undefined ? null : (
					<IconButton
						aria-label={t("explainOption", label)}
						className={styles["explainOption"]}
						data-ask-explain={label}
						density="default"
						hierarchy="tertiary"
						onClick={() => {
							setExplained(explained?.option === label ? undefined : { option: label });
						}}
						semantic={explained?.option === label ? "information" : "neutral"}
					>
						<InfoIcon />
					</IconButton>
				)}
				<DetailsButton details={details} label={label} question={index} />
			</div>
			{picked.includes(label) ? (
				<div className={styles["optionNote"]}>
					<TextArea
						aria-label={t("optionNoteOn", label)}
						data-ask-option-note={label}
						disabled={disabled}
						onValueChange={(note) => {
							onChange({ ...answer, notes: { ...notes, [label]: note } });
						}}
						placeholder={t("optionNote")}
						rows={1}
						value={notes[label] ?? ""}
					/>
				</div>
			) : null}
		</div>
	));

	return (
		<div className={styles["question"]}>
			<Stack align="stretch" className={styles["fields"]} gap="medium">
				<div className={styles["questionHead"]}>
					<div>
						{titled ? <div className={styles["prompt"]}>{question.prompt}</div> : null}
						{question.context === undefined ? null : <div className={styles["quiet"]}>{question.context}</div>}
					</div>
					{session === undefined ? null : (
						<Button
							aria-label={t("explainQuestion")}
							data-ask-explain=""
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								setExplained(
									explained !== undefined && explained.option === undefined
										? undefined
										: { option: undefined },
								);
							}}
						>
							<InfoIcon />
							{t("explain")}
						</Button>
					)}
				</div>
				{type === "single" ? (
					<Radio.Group
						aria-label={question.prompt}
						disabled={disabled}
						onValueChange={(label) => {
							pick([String(label)]);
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
						onValueChange={pick}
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
			</Stack>
			{session === undefined || explained === undefined ? null : (
				<Explanation
					about={{
						conversation,
						question,
						...(explained.option === undefined ? {} : { option: explained.option }),
					}}
					key={explained.option ?? ""}
					onClose={() => {
						setExplained(undefined);
					}}
					request={request}
					session={session}
				/>
			)}
		</div>
	);
}
