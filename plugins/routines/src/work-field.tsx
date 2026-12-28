// What a routine does, as a person writes it: a prompt for an agent, a command that needs no model, or several steps.
import { Tabs, TextArea } from "@earendil-works/elanor-react";
import type { ReactNode } from "react";
import type { Draft, Step } from "../contract.ts";
import { Labelled } from "./labelled.tsx";
import { ModelField } from "./model-field.tsx";
import styles from "./routines.module.css";
import { StepsField } from "./steps-field.tsx";
import { useWords } from "./words.ts";

type Way = "agent" | "command" | "steps";

/** `draft` done in another way, with what it said so far as the first step. */
function doneIn(way: Way, draft: Draft, first: string): Draft {
	const { command, steps, model, rounds, ...rest } = draft;
	const agent = { ...rest, rounds, ...(model === undefined ? {} : { model }) };

	if (way === "agent") {
		return agent;
	}

	if (way === "command") {
		return { ...agent, command: command ?? "" };
	}

	const step: Step =
		command === undefined
			? { kind: "agent", name: first, prompt: draft.prompt, ...(model === undefined ? {} : { model }) }
			: { kind: "command", name: first, command };

	return { ...rest, rounds: 1, steps: steps ?? [step] };
}

export function WorkField({
	draft,
	onChange,
}: {
	readonly draft: Draft;
	readonly onChange: (draft: Draft) => void;
}): ReactNode {
	const t = useWords();
	const { command, steps } = draft;
	const other = command === undefined ? "agent" : "command";
	const way: Way = steps === undefined ? other : "steps";

	return (
		<div className={styles["fields"]} data-routine-work={way}>
			<Tabs.Root
				onValueChange={(next: Way) => {
					onChange(doneIn(next, draft, t("stepNew")));
				}}
				value={way}
			>
				<Tabs.List aria-label={t("does")}>
					<Tabs.Tab value="agent">{t("anAgent")}</Tabs.Tab>
					<Tabs.Tab value="command">{t("aCommand")}</Tabs.Tab>
					<Tabs.Tab value="steps">{t("severalSteps")}</Tabs.Tab>
					<Tabs.Indicator />
				</Tabs.List>
			</Tabs.Root>
			{steps === undefined ? null : (
				<StepsField
					draft={draft}
					onChange={(next) => {
						onChange({ ...draft, steps: next });
					}}
					steps={steps}
				/>
			)}
			{way === "agent" ? (
				<>
					<Labelled hint={t("promptHint")} label={t("prompt")}>
						{(id) => (
							<TextArea
								id={id}
								onValueChange={(prompt) => {
									onChange({ ...draft, prompt });
								}}
								rows={5}
								value={draft.prompt}
							/>
						)}
					</Labelled>
					<div className={styles["starts"]}>
						<ModelField
							model={draft.model}
							onChange={(model) => {
								const { model: _model, ...rest } = draft;
								onChange(model === undefined ? rest : { ...rest, model });
							}}
							place={draft.place}
						/>
						<p className={styles["quiet"]}>{t("modelHint")}</p>
					</div>
				</>
			) : null}
			{way === "command" ? (
				<Labelled hint={t("commandHint")} label={t("commandLabel")}>
					{(id) => (
						<TextArea
							id={id}
							monospace
							onValueChange={(next) => {
								onChange({ ...draft, command: next });
							}}
							rows={3}
							value={command ?? ""}
						/>
					)}
				</Labelled>
			) : null}
		</div>
	);
}
