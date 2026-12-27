// The fields of a routine, the same on an agent's draft, on one built by hand and on one that is changed.
import { Input, TextArea } from "@earendil-works/elanor-react";
import { PickRow, RowList, SwitchRow } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useId, useState } from "react";
import type { Draft, Level } from "../contract.ts";
import { NumberField } from "./number-field.tsx";
import styles from "./routines.module.css";
import { StartsField } from "./starts-field.tsx";
import { useWords, type Words } from "./words.ts";

interface FieldsProps {
	readonly draft: Draft;
	readonly onChange: (draft: Draft) => void;
}

export function DraftFields({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();

	return (
		<div className={styles["fields"]} data-routine-fields="">
			<Labelled label={t("name")}>
				{(id) => (
					<Input
						id={id}
						maxLength={100}
						onValueChange={(name) => {
							onChange({ ...draft, name });
						}}
						value={draft.name}
					/>
				)}
			</Labelled>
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
			<StartsField
				onChange={({ when, on }) => {
					const { when: _when, on: _on, ...rest } = draft;
					onChange({ ...rest, ...(when === undefined ? {} : { when }), ...(on === undefined ? {} : { on }) });
				}}
				value={draft}
			/>
			<CheckField draft={draft} onChange={onChange} />
			<MayUseFields draft={draft} onChange={onChange} />
			<RowList>
				<SwitchRow
					checked={draft.memory}
					description={t("memoryNote")}
					label={t("memory")}
					onChange={(memory) => {
						onChange({ ...draft, memory });
					}}
				/>
			</RowList>
			<LimitFields draft={draft} onChange={onChange} />
		</div>
	);
}

function CheckField({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();
	const { check, ...rest } = draft;

	return (
		<div className={styles["fields"]}>
			<Labelled hint={t("onlyIfHint")} label={t("onlyIf")}>
				{(id) => (
					<Input
						id={id}
						onValueChange={(command) => {
							onChange(
								command === "" ? rest : { ...rest, check: { command, changed: check?.changed ?? false } },
							);
						}}
						placeholder="gh pr list --search review-requested:@me"
						value={check?.command ?? ""}
					/>
				)}
			</Labelled>
			{check === undefined ? null : (
				<RowList>
					<SwitchRow
						checked={check.changed}
						description={t("onlyIfNewNote")}
						label={t("onlyIfNew")}
						onChange={(changed) => {
							onChange({ ...rest, check: { ...check, changed } });
						}}
					/>
				</RowList>
			)}
		</div>
	);
}

/** What a level lets a run do, in words. */
export const levelWords = (level: Level, t: Words): { readonly name: string; readonly note: string } =>
	({
		read: { name: t("read"), note: t("readNote") },
		edit: { name: t("editFiles"), note: t("editNote") },
		commands: { name: t("commands"), note: t("commandsNote") },
	})[level];

function MayUseFields({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();
	const levels: readonly Level[] = ["read", "edit", "commands"];

	return (
		<div className={styles["fields"]}>
			<RowList>
				<PickRow<Level>
					description={levelWords(draft.level, t).note}
					label={t("level")}
					onPick={(level) => {
						onChange({ ...draft, level });
					}}
					options={levels.map((value) => ({ value, label: levelWords(value, t).name }))}
					value={draft.level}
				/>
			</RowList>
			{draft.level === "commands" ? (
				<LinesField
					hint={t("bannedHint")}
					label={t("bannedHere")}
					onChange={(bans) => {
						onChange({ ...draft, bans });
					}}
					value={draft.bans}
				/>
			) : null}
			<LinesField
				hint={t("toolsHint")}
				label={t("tools")}
				onChange={(tools) => {
					onChange({ ...draft, tools });
				}}
				value={draft.tools}
			/>
			<p className={styles["quiet"]}>{t("blockedNote")}</p>
		</div>
	);
}

function LimitFields({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();

	return (
		<div className={styles["pair"]}>
			<NumberField
				label={t("minutesLabel")}
				max={1440}
				min={1}
				onChange={(minutes) => {
					onChange({ ...draft, minutes });
				}}
				value={draft.minutes}
			/>
			<NumberField
				label={t("dollarsLabel")}
				max={1000}
				min={0.01}
				onChange={(dollars) => {
					onChange({ ...draft, dollars });
				}}
				value={draft.dollars}
				whole={false}
			/>
			<NumberField
				label={t("failuresLabel")}
				max={20}
				min={1}
				onChange={(failures) => {
					onChange({ ...draft, failures });
				}}
				value={draft.failures}
			/>
			<NumberField
				label={t("roundsLabel")}
				max={50}
				min={1}
				onChange={(rounds) => {
					onChange({ ...draft, rounds });
				}}
				value={draft.rounds}
			/>
			<p className={styles["quiet"]}>{t("roundsHint")}</p>
		</div>
	);
}

function LinesField({
	label,
	hint,
	value,
	onChange,
}: {
	readonly label: string;
	readonly hint: string;
	readonly value: readonly string[];
	readonly onChange: (value: string[]) => void;
}): ReactNode {
	const [typed, setTyped] = useState(value.join("\n"));

	return (
		<Labelled hint={hint} label={label}>
			{(id) => (
				<TextArea
					id={id}
					monospace
					onValueChange={(text) => {
						setTyped(text);

						onChange(
							text
								.split("\n")
								.map((line) => line.trim())
								.filter((line) => line !== ""),
						);
					}}
					rows={Math.max(2, value.length + 1)}
					value={typed}
				/>
			)}
		</Labelled>
	);
}

function Labelled({
	label,
	hint,
	children,
}: {
	readonly label: string;
	readonly hint?: string;
	readonly children: (id: string) => ReactNode;
}): ReactNode {
	const id = useId();

	return (
		<div className={styles["labelled"]}>
			<label htmlFor={id}>{label}</label>
			{children(id)}
			{hint === undefined ? null : <p className={styles["quiet"]}>{hint}</p>}
		</div>
	);
}
