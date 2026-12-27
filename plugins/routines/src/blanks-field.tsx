// The blanks of a routine: the fields that define them, and the ones that fill them in.
import { Button, IconButton, Input } from "@earendil-works/elanor-react";
import { AddIcon, CloseIcon, PickRow, RowList, SwitchRow } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { Blank } from "../contract.ts";
import { Labelled } from "./labelled.tsx";
import styles from "./routines.module.css";
import { TypedField } from "./typed-field.tsx";
import { useWords } from "./words.ts";

interface BlanksProps {
	readonly blanks: readonly Blank[];
	readonly onChange: (blanks: Blank[]) => void;
}

const changedAt = (blanks: readonly Blank[], at: number, change: Partial<Blank>): Blank[] =>
	blanks.map((blank, index) => (index === at ? { ...blank, ...change } : blank));

const freeKey = (blanks: readonly Blank[]): string => {
	const taken = new Set(blanks.map(({ key }) => key));
	let count = 1;

	while (taken.has(`blank_${String(count)}`)) {
		count += 1;
	}

	return `blank_${String(count)}`;
};

/** Defines blanks. */
export function BlanksField({ blanks, onChange }: BlanksProps): ReactNode {
	const t = useWords();

	return (
		<div className={styles["starts"]} data-routine-blanks="">
			<div className={styles["fieldHead"]}>
				<b>{t("blanks")}</b>
				<Button
					hierarchy="tertiary"
					iconStart={<AddIcon />}
					onClick={() => {
						const key = freeKey(blanks);
						onChange([...blanks, { key, label: key, value: "", choices: [], ask: false }]);
					}}
				>
					{t("addBlank")}
				</Button>
			</div>
			{[...blanks.entries()].map(([at, blank]) => (
				<BlankField
					blank={blank}
					key={at}
					onChange={(change) => {
						onChange(changedAt(blanks, at, change));
					}}
					onRemove={() => {
						onChange(blanks.filter((_blank, index) => index !== at));
					}}
				/>
			))}
			<p className={styles["quiet"]}>{t("blanksHint")}</p>
		</div>
	);
}

function BlankField({
	blank,
	onChange,
	onRemove,
}: {
	readonly blank: Blank;
	readonly onChange: (change: Partial<Blank>) => void;
	readonly onRemove: () => void;
}): ReactNode {
	const t = useWords();
	const [choices, setChoices] = useState(blank.choices.join(", "));

	return (
		<div className={styles["item"]}>
			<div className={styles["pair"]}>
				<TypedField
					label={t("blankKey")}
					onChange={(key) => {
						onChange({ key });
					}}
					pattern={/^[a-z][a-z0-9_]{0,29}$/}
					value={blank.key}
				/>
				<TypedField
					label={t("blankLabel")}
					onChange={(label) => {
						onChange({ label });
					}}
					pattern={/^.{1,80}$/}
					value={blank.label}
				/>
				<TypedField
					label={t("blankValue")}
					onChange={(value) => {
						onChange({ value });
					}}
					pattern={/^.{0,2000}$/}
					value={blank.value}
				/>
				<IconButton aria-label={t("remove")} hierarchy="tertiary" onClick={onRemove}>
					<CloseIcon />
				</IconButton>
			</div>
			<Labelled label={t("blankChoices")}>
				{(id) => (
					<Input
						id={id}
						onValueChange={(text) => {
							setChoices(text);

							onChange({
								choices: text
									.split(",")
									.map((choice) => choice.trim())
									.filter((choice) => choice !== ""),
							});
						}}
						value={choices}
					/>
				)}
			</Labelled>
			<RowList>
				<SwitchRow
					checked={blank.ask}
					label={t("blankAsk")}
					onChange={(ask) => {
						onChange({ ask });
					}}
				/>
			</RowList>
		</div>
	);
}

/** Fills blanks in. */
export function FillFields({ blanks, onChange }: BlanksProps): ReactNode {
	const t = useWords();

	return blanks.map(({ key, label, value, choices }, at) => {
		const say = (next: string): void => {
			onChange(changedAt(blanks, at, { value: next }));
		};

		return choices.length > 0 ? (
			<RowList key={key}>
				<PickRow<string>
					label={label}
					onPick={say}
					options={[
						...(choices.includes(value) ? [] : [{ value, label: t("noValue") }]),
						...choices.map((choice) => ({ value: choice, label: choice })),
					]}
					value={value}
				/>
			</RowList>
		) : (
			<Labelled key={key} label={label}>
				{(id) => <Input data-routine-blank={key} id={id} onValueChange={say} value={value} />}
			</Labelled>
		);
	});
}
