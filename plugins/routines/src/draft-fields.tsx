// The fields of a routine, the same on an agent's draft, on one built by hand and on one that is changed.
import { Input, TextArea } from "@earendil-works/elanor-react";
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, PickRow, RowList, SwitchRow, useThings, ValueRow } from "@earendil-works/pi-roam/v1/web";
import { LocationPicker, useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import { type Draft, type Level, Room } from "../contract.ts";
import { messages } from "../messages.ts";
import { clashes } from "./at-once.ts";
import { BlanksField } from "./blanks-field.tsx";
import { Labelled } from "./labelled.tsx";
import { NumberField } from "./number-field.tsx";
import styles from "./routines.module.css";
import { StartsField } from "./starts-field.tsx";
import { TellsField } from "./tells-field.tsx";
import { useWords, type Words } from "./words.ts";
import { WorkField } from "./work-field.tsx";

interface FieldsProps {
	readonly draft: Draft;
	readonly onChange: (draft: Draft) => void;
}

export function DraftFields({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();
	const agent = draft.command === undefined;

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
			<StartsField
				draft={draft}
				onChange={(starts) => {
					onChange({ ...draft, starts });
				}}
			/>
			<WorkField draft={draft} onChange={onChange} />
			<WhereField draft={draft} onChange={onChange} />
			<RoomField draft={draft} onChange={onChange} />
			<BlanksField
				blanks={draft.blanks}
				onChange={(blanks) => {
					onChange({ ...draft, blanks });
				}}
			/>
			<TellsField
				onChange={(tells) => {
					onChange({ ...draft, tells });
				}}
				place={draft.place}
				tells={draft.tells}
			/>
			<CheckField draft={draft} onChange={onChange} />
			{agent ? <MayUseFields draft={draft} onChange={onChange} /> : null}
			<RowList>
				{agent ? (
					<SwitchRow
						checked={draft.memory}
						description={t("memoryNote")}
						label={t("memory")}
						onChange={(memory) => {
							onChange({ ...draft, memory });
						}}
					/>
				) : null}
				{draft.room === undefined ? (
					<SwitchRow
						checked={draft.apart === true}
						description={t("apartNote")}
						label={t("apart")}
						onChange={(apart) => {
							onChange({ ...draft, apart });
						}}
					/>
				) : null}
				<SwitchRow
					checked={draft.callable}
					description={t("callableNote")}
					label={t("callable")}
					onChange={(callable) => {
						onChange({ ...draft, callable });
					}}
				/>
			</RowList>
			<LimitFields draft={draft} onChange={onChange} />
			<ErrorLine text={clashes(draft) ? t("needsApart") : undefined} />
		</div>
	);
}

function WhereField({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();
	const usual = useNearestDefaults(draft.place);
	const { at, ...rest } = draft;

	const back = {
		title: messages.message("placeFolder"),
		value: usual.kind === "ready" ? (usual.defaults?.location ?? null) : null,
		onPick: () => {
			onChange(rest);
		},
	};

	return (
		<RowList>
			<ValueRow
				control={
					<LocationPicker
						empty={messages.message("placeFolder")}
						look="row"
						onChange={(next) => {
							onChange({ ...rest, at: next });
						}}
						preset={back}
						value={at ?? null}
						workspace={draft.place}
					/>
				}
				data={{ "data-routine-at": "" }}
				label={t("worksIn")}
			/>
		</RowList>
	);
}

/** Shown once the place has a room to choose. */
function RoomField({ draft, onChange }: FieldsProps): ReactNode {
	const t = useWords();
	const rooms = useThings(draft.place, { kind: Room });
	const { room, ...rest } = draft;
	const options = rooms.kind === "ready" ? rooms.rows.map(({ thing, name }) => ({ value: thing, label: name })) : [];

	if (options.length === 0 && room === undefined) {
		return null;
	}

	const known = room === undefined || options.some(({ value }) => value === room);

	return (
		<RowList>
			<PickRow<ThingId | "">
				description={t("roomNote")}
				label={t("room")}
				onPick={(next) => {
					onChange(next === "" ? rest : { ...rest, room: next });
				}}
				options={[
					{ value: "", label: t("noRoom") },
					...options,
					...(known ? [] : [{ value: room, label: t("roomGone") }]),
				]}
				value={room ?? ""}
			/>
		</RowList>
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
	const agent = draft.command === undefined;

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
			{agent ? (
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
			) : null}
			<NumberField
				label={t("atOnce")}
				max={10}
				min={1}
				onChange={(atOnce) => {
					onChange({ ...draft, atOnce });
				}}
				value={draft.atOnce ?? 1}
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
			{agent ? (
				<>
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
				</>
			) : null}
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
