// Who a pet is: its name, how it talks, and its nature.
import { Input, TextArea } from "@earendil-works/elanor-react";
import { type ReactNode, useEffect, useEffectEvent, useId, useState } from "react";
import type { Nature, Pet } from "./pet.ts";
import styles from "./pets-page.module.css";
import { useWords } from "./words.ts";

const USUAL = 5;
const PAUSE_MS = 500;

const TRAITS = [
	["lively", "livelyLow", "livelyHigh"],
	["curious", "curiousLow", "curiousHigh"],
	["friendly", "friendlyLow", "friendlyHigh"],
	["sleepy", "sleepyLow", "sleepyHigh"],
] as const satisfies readonly (readonly [keyof Nature, string, string])[];

type Told = Pick<Pet, "name" | "about" | "character" | "nature">;

export function Personality(props: {
	readonly pet: Pet;
	readonly onChange: (change: Partial<Told>) => void;
}): ReactNode {
	const { pet, onChange } = props;
	const { name, about, character = "", nature = {} } = pet;
	const t = useWords();

	return (
		<section>
			<h3>{t("personality")}</h3>
			<div className={styles["pair"]}>
				<Text
					isLive
					label={t("name")}
					max={40}
					onSave={(text) => {
						onChange({ name: text === "" ? name : text });
					}}
					value={name}
				/>
				<Text
					isLive
					label={t("about")}
					max={200}
					onSave={(text) => {
						onChange({ about: text });
					}}
					value={about}
				/>
			</div>
			<Text
				isLive
				isLong
				label={t("character")}
				max={500}
				onSave={(text) => {
					onChange({ character: text === "" ? undefined : text });
				}}
				placeholder={t("characterHint")}
				value={character}
			/>
			<div className={styles["traits"]}>
				{TRAITS.map(([trait, low, high]) => (
					<Slider
						high={t(high)}
						key={trait}
						label={t(trait)}
						low={t(low)}
						onSave={(value) => {
							onChange({ nature: { ...nature, [trait]: value } });
						}}
						value={nature[trait] ?? USUAL}
					/>
				))}
			</div>
		</section>
	);
}

/** Saved once somebody is done with it; also in every pause while they write when it is `isLive`. */
export function Text(props: {
	readonly label: string;
	readonly value: string;
	readonly max: number;
	readonly isLong?: boolean;
	readonly isLive?: boolean;
	readonly placeholder?: string;
	readonly onSave: (text: string) => void;
}): ReactNode {
	const { label, value, max, isLong = false, isLive = false, placeholder, onSave } = props;
	const id = useId();
	const [draft, setDraft] = useState<string>();

	const save = () => {
		if (draft !== undefined && draft.trim() !== value) {
			onSave(draft.trim());
		}
	};

	const pause = useEffectEvent(save);

	useEffect(() => {
		if (!isLive || draft === undefined) {
			return undefined;
		}

		const timer = setTimeout(pause, PAUSE_MS);

		return () => {
			clearTimeout(timer);
		};
	}, [isLive, draft]);

	const shared = {
		id,
		maxLength: max,
		onBlur: () => {
			setDraft(undefined);
			save();
		},
		value: draft ?? value,
		...(placeholder === undefined ? {} : { placeholder }),
	};

	return (
		<div className={styles["field"]}>
			<label htmlFor={id}>{label}</label>
			{isLong ? (
				<TextArea {...shared} onValueChange={setDraft} rows={3} />
			) : (
				<Input
					{...shared}
					onChange={({ currentTarget }) => {
						setDraft(currentTarget.value);
					}}
					onKeyDown={({ key, currentTarget }) => {
						if (key === "Enter") {
							currentTarget.blur();
						}
					}}
				/>
			)}
		</div>
	);
}

function Slider(props: {
	readonly label: string;
	readonly low: string;
	readonly high: string;
	readonly value: number;
	readonly onSave: (value: number) => void;
}): ReactNode {
	const { label, low, high, value, onSave } = props;
	const [draft, setDraft] = useState<number>();

	const save = () => {
		if (draft !== undefined && draft !== value) {
			onSave(draft);
		}

		setDraft(undefined);
	};

	return (
		<label className={styles["trait"]}>
			<span>{label}</span>
			<input
				max={10}
				min={0}
				onBlur={save}
				onChange={({ currentTarget }) => {
					setDraft(Number(currentTarget.value));
				}}
				onKeyUp={save}
				onPointerUp={save}
				type="range"
				value={draft ?? value}
			/>
			<small>
				<span>{low}</span>
				<span>{high}</span>
			</small>
		</label>
	);
}
