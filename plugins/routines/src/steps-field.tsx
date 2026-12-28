// The steps of a routine, as a person writes them: one card each, in the order they are done.
import { Button, IconButton, Input, TextArea } from "@earendil-works/elanor-react";
import {
	AddIcon,
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	CloseIcon,
	ErrorLine,
	PickRow,
	RowList,
} from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Draft, Level, Step } from "../contract.ts";
import { backTo } from "./doing.ts";
import { levelWords } from "./level-words.ts";
import { ModelField } from "./model-field.tsx";
import { NumberField } from "./number-field.tsx";
import styles from "./routines.module.css";
import { stepsProblem, TIMES } from "./walk.ts";
import { useWords } from "./words.ts";

const STEPS_MAX = 12;
const LEVELS: readonly Level[] = ["read", "edit", "commands"];

/** `steps` without a way back that is none any more. */
const tidied = (steps: readonly Step[]): Step[] =>
	steps.map((step) => {
		const { back, ...rest } = step;

		return back === undefined || backTo(steps, step).includes(back) ? step : rest;
	});

const swapped = (steps: readonly Step[], at: number): Step[] =>
	tidied([...steps.slice(0, at), ...steps.slice(at, at + 2).reverse(), ...steps.slice(at + 2)]);

export function StepsField({
	draft,
	steps,
	onChange,
}: {
	readonly draft: Draft;
	readonly steps: readonly Step[];
	readonly onChange: (steps: Step[]) => void;
}): ReactNode {
	const t = useWords();

	const change = (at: number, next: Step): void => {
		const before = steps[at]?.name;

		onChange(
			steps.map((each, index) => {
				if (index === at) {
					return next;
				}

				return each.back === before && before !== undefined ? { ...each, back: next.name } : each;
			}),
		);
	};

	const add = (step: Step): void => {
		onChange([...steps, step]);
	};

	const named = (name: string): string =>
		steps.some((each) => each.name === name) ? `${name} ${String(steps.length + 1)}` : name;

	return (
		<div className={styles["starts"]} data-routine-steps={steps.length}>
			<p className={styles["quiet"]}>{t("stepsHint")}</p>
			{steps.map((step, at) => (
				<div className={styles["step"]} data-routine-step={step.kind} key={String(at)}>
					<div className={styles["itemHead"]}>
						<span className={styles["initial"]}>{at + 1}</span>
						<Input
							aria-label={t("stepName", at + 1)}
							maxLength={100}
							onValueChange={(name) => {
								change(at, { ...step, name });
							}}
							value={step.name}
						/>
						<span className={styles["quiet"]}>{t(KINDS[step.kind])}</span>
						<IconButton
							aria-label={t("stepUp", step.name)}
							disabled={at === 0}
							hierarchy="tertiary"
							onClick={() => {
								onChange(swapped(steps, at - 1));
							}}
						>
							<ArrowUpwardIcon />
						</IconButton>
						<IconButton
							aria-label={t("stepDown", step.name)}
							disabled={at === steps.length - 1}
							hierarchy="tertiary"
							onClick={() => {
								onChange(swapped(steps, at));
							}}
						>
							<ArrowDownwardIcon />
						</IconButton>
						<IconButton
							aria-label={t("stepRemove", step.name)}
							hierarchy="tertiary"
							onClick={() => {
								onChange(tidied(steps.filter((each) => each !== step)));
							}}
						>
							<CloseIcon />
						</IconButton>
					</div>
					<StepFields
						back={backTo(steps, step)}
						draft={draft}
						onChange={(next) => {
							change(at, next);
						}}
						step={step}
					/>
				</div>
			))}
			{steps.length === STEPS_MAX ? null : (
				<div className={styles["actions"]}>
					<Button
						data-routine-add="agent"
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						onClick={() => {
							add({ kind: "agent", name: named(t("stepNew")), prompt: "" });
						}}
					>
						{t("anAgent")}
					</Button>
					<Button
						data-routine-add="command"
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						onClick={() => {
							add({ kind: "command", name: named(t("stepNew")), command: "" });
						}}
					>
						{t("stepCommand")}
					</Button>
					<Button
						data-routine-add="approval"
						hierarchy="tertiary"
						iconStart={<AddIcon />}
						onClick={() => {
							const back = steps.findLast(({ kind }) => kind !== "approval")?.name;
							add({ kind: "approval", name: named(t("approvalNew")), ...(back === undefined ? {} : { back }) });
						}}
					>
						{t("anApproval")}
					</Button>
				</div>
			)}
			<ErrorLine text={stepsProblem(steps)} />
		</div>
	);
}

/** What each kind of step is called. */
export const KINDS = { agent: "anAgent", command: "stepCommand", approval: "anApproval" } as const;

function StepFields({
	step,
	back,
	draft,
	onChange,
}: {
	readonly step: Step;
	/** The steps it can send back to. */
	readonly back: readonly string[];
	readonly draft: Draft;
	readonly onChange: (step: Step) => void;
}): ReactNode {
	const t = useWords();

	return (
		<>
			{step.kind === "agent" ? (
				<TextArea
					aria-label={t("prompt")}
					onValueChange={(prompt) => {
						onChange({ ...step, prompt });
					}}
					placeholder={t("stepPrompt")}
					rows={3}
					value={step.prompt}
				/>
			) : null}
			{step.kind === "command" ? (
				<TextArea
					aria-label={t("commandLabel")}
					monospace
					onValueChange={(command) => {
						onChange({ ...step, command });
					}}
					placeholder="npm test"
					rows={1}
					value={step.command}
				/>
			) : null}
			{step.kind === "approval" ? <p className={styles["quiet"]}>{t("approvalHint")}</p> : null}
			<RowList>
				{step.kind === "agent" ? (
					<PickRow<Level>
						label={t("level")}
						onPick={(level) => {
							onChange({ ...step, level });
						}}
						options={LEVELS.map((value) => ({ value, label: levelWords(value, t).name }))}
						value={step.level ?? draft.level}
					/>
				) : null}
				{back.length === 0 ? null : (
					<PickRow
						label={step.kind === "approval" ? t("sendsBackTo") : t("whenNotGood")}
						onPick={(name) => {
							const { back: _back, ...rest } = step;
							onChange(name === "" ? rest : { ...rest, back: name });
						}}
						options={[
							{ value: "", label: step.kind === "approval" ? t("noBack") : t("thenFailed") },
							...back.map((name) => ({ value: name, label: t("backTo", name) })),
						]}
						value={step.back ?? ""}
					/>
				)}
			</RowList>
			{step.kind === "approval" || step.back === undefined ? null : (
				<div className={styles["pair"]}>
					<NumberField
						label={t("timesLabel")}
						max={20}
						min={1}
						onChange={(times) => {
							onChange({ ...step, times });
						}}
						value={step.times ?? TIMES}
					/>
				</div>
			)}
			{step.kind === "agent" ? (
				<ModelField
					model={step.model}
					onChange={(model) => {
						const { model: _model, ...rest } = step;
						onChange(model === undefined ? rest : { ...rest, model });
					}}
					place={draft.place}
				/>
			) : null}
		</>
	);
}
