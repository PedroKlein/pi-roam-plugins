// When a routine starts, as a person picks it, with the next times it comes round.
import { Input } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PickRow, RowList, useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useId, useState } from "react";
import { type Draft, Making, type When } from "../contract.ts";
import { HappeningField, type HappeningKind, happeningKind, useRoutinesIn } from "./happening-field.tsx";
import { NumberField } from "./number-field.tsx";
import styles from "./routines.module.css";
import { useNow } from "./use-now.ts";
import { DAYS } from "./when-words.ts";
import { comes, dayOf, timeOf, useWords } from "./words.ts";

type Starts = Pick<Draft, "when" | "zone">;
type Kind = When["kind"] | HappeningKind | "hand";

const NO_READ = [] as const;
const WORKDAYS = DAYS.slice(0, 5);

/** The next times `starts` comes round, or why it can't. */
export function useNext({ when, zone }: Starts): { readonly times: readonly number[]; readonly problem?: string } {
	const hold = useHeld(Making, {}, NO_READ);
	const making = hold.kind === "ready" ? hold.held.plain : undefined;
	const host = useHost();
	const [next, setNext] = useState<{ readonly times: readonly number[]; readonly problem?: string }>({ times: [] });
	const key = JSON.stringify(when ?? null);

	useEffect(() => {
		let live = true;
		const asked = JSON.parse(key) as When | null;

		if (making !== undefined && asked !== null) {
			host
				.root(async (ctx) => making.times({ when: asked, zone }, ctx), BACKGROUND_CONTEXT)
				.then(
					(times) => {
						if (live) {
							setNext({ times });
						}
					},
					(error: unknown) => {
						if (live) {
							setNext({ times: [], problem: error instanceof Error ? error.message : String(error) });
						}
					},
				);
		}

		return () => {
			live = false;
		};
	}, [making, key, zone, host]);

	return when === undefined ? { times: [] } : next;
}

/** The next times in one line. */
export function NextTimes(starts: Starts): ReactNode {
	const t = useWords();
	const { times, problem } = useNext(starts);
	const now = useNow();

	if (problem !== undefined) {
		return (
			<p className={styles["problem"]} role="alert">
				{problem}
			</p>
		);
	}

	const [first, ...later] = times;
	const inWords = starts.when?.kind === "every" ? timeOf : dayOf;

	return first === undefined ? null : (
		<p className={styles["quiet"]}>{t("next", [comes(first, now, t), ...later.map(inWords)].join(", "))}</p>
	);
}

const tomorrow = (): string => {
	const day = new Date();
	day.setDate(day.getDate() + 1);

	return `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
};

type Starting = Pick<Draft, "on" | "when">;

function starting(kind: Kind, before: When | undefined, other: WorkspaceId | undefined): Starting {
	const at = before !== undefined && "at" in before ? before.at : "08:00";

	switch (kind) {
		case "hand":
			return {};
		case "weekly":
			return { when: { kind, days: WORKDAYS, at } };
		case "monthly":
			return { when: { kind, day: 1, at } };
		case "every":
			return { when: { kind, minutes: 60 } };
		case "once":
			return { when: { kind, date: tomorrow(), at } };
		case "done":
		case "failed":
		case "asks":
			return { on: { kind: "session", is: kind } };
		case "routine":
			return other === undefined ? {} : { on: { kind, routine: other, is: "ended" } };
	}
}

export function StartsField({
	value,
	onChange,
}: {
	readonly value: Draft;
	readonly onChange: (starts: Starting) => void;
}): ReactNode {
	const t = useWords();
	const { when, zone, on } = value;
	const others = useRoutinesIn(value.place).filter(({ routine }) => routine !== value.routine);
	const [other] = others;
	const kind = on === undefined ? (when?.kind ?? "hand") : happeningKind(on);

	return (
		<div className={styles["starts"]} data-routine-starts={kind}>
			<RowList>
				<PickRow<Kind>
					label={t("starts")}
					onPick={(next) => {
						onChange(starting(next, when, other?.routine));
					}}
					options={[
						{ value: "hand", label: t("startsByHand") },
						{ value: "weekly", label: t("startsWeekly") },
						{ value: "every", label: t("startsEvery") },
						{ value: "monthly", label: t("startsMonthly") },
						{ value: "once", label: t("startsOnce") },
						{ value: "done", label: t("startsDone") },
						{ value: "failed", label: t("startsFailed") },
						{ value: "asks", label: t("startsAsks") },
						...(other === undefined && kind !== "routine"
							? []
							: [{ value: "routine" as const, label: t("startsRoutine") }]),
					]}
					value={kind}
				/>
			</RowList>
			{on?.kind === "routine" ? (
				<HappeningField
					on={on}
					onChange={(next) => {
						onChange({ on: next });
					}}
					routines={others}
				/>
			) : null}
			{on?.kind === "session" ? <p className={styles["quiet"]}>{t("sessionsHint")}</p> : null}
			{when === undefined ? null : (
				<Details
					onChange={(next) => {
						onChange({ when: next });
					}}
					when={when}
				/>
			)}
			<NextTimes when={when} zone={zone} />
			{when === undefined || when.kind === "every" ? null : <p className={styles["quiet"]}>{t("zoneIs", zone)}</p>}
		</div>
	);
}

function Details({ when, onChange }: { readonly when: When; readonly onChange: (when: When) => void }): ReactNode {
	const t = useWords();

	return (
		<div className={styles["pair"]}>
			{when.kind === "weekly" ? (
				<div className={styles["days"]}>
					{DAYS.map((day) => (
						<button
							aria-pressed={when.days.includes(day)}
							className={styles["day"]}
							key={day}
							onClick={() => {
								const days = DAYS.filter((each) => when.days.includes(each) !== (each === day));

								if (days.length > 0) {
									onChange({ ...when, days });
								}
							}}
							type="button"
						>
							{`${day.charAt(0).toUpperCase()}${day.slice(1)}`}
						</button>
					))}
				</div>
			) : null}
			{when.kind === "monthly" ? (
				<NumberField
					label={t("dayOfMonth")}
					max={31}
					min={1}
					onChange={(day) => {
						onChange({ ...when, day });
					}}
					value={when.day}
				/>
			) : null}
			{when.kind === "every" ? (
				<NumberField
					label={t("everyMinutes")}
					max={1440}
					min={5}
					onChange={(minutes) => {
						onChange({ ...when, minutes });
					}}
					value={when.minutes}
				/>
			) : null}
			{when.kind === "once" ? (
				<TypedField
					label={t("date")}
					onChange={(date) => {
						onChange({ ...when, date });
					}}
					pattern={/^\d{4}-\d{2}-\d{2}$/}
					value={when.date}
				/>
			) : null}
			{when.kind === "every" ? null : (
				<TypedField
					label={t("time")}
					onChange={(at) => {
						onChange({ ...when, at });
					}}
					pattern={/^([01][0-9]|2[0-3]):[0-5][0-9]$/}
					value={when.at}
				/>
			)}
		</div>
	);
}

/** A short text that counts once it fits `pattern`, and goes back to what counts when left. */
function TypedField({
	label,
	value,
	pattern,
	onChange,
}: {
	readonly label: string;
	readonly value: string;
	readonly pattern: RegExp;
	readonly onChange: (value: string) => void;
}): ReactNode {
	const id = useId();
	const [typed, setTyped] = useState<string>();
	const shown = typed ?? value;

	return (
		<div className={styles["short"]}>
			<label htmlFor={id}>{label}</label>
			<Input
				id={id}
				aria-invalid={!pattern.test(shown)}
				onBlur={() => {
					setTyped(undefined);
				}}
				onValueChange={(next) => {
					setTyped(next);

					if (pattern.test(next)) {
						onChange(next);
					}
				}}
				value={shown}
			/>
		</div>
	);
}
