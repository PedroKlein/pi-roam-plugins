// When a routine starts, as a person picks it, with the next times it comes round.
import { Button, IconButton } from "@earendil-works/elanor-react";
import { BACKGROUND_CONTEXT, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { AddIcon, CloseIcon, PickRow, RowList, useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { type Draft, Making, type Starting, type Watched, type When } from "../contract.ts";
import { HappeningField, type HappeningKind, happeningKind, useRoutinesIn } from "./happening-field.tsx";
import { NumberField } from "./number-field.tsx";
import styles from "./routines.module.css";
import { isHappening, isTime, isWatched } from "./start-kinds.ts";
import { TypedField } from "./typed-field.tsx";
import { useNow } from "./use-now.ts";
import { WatchField } from "./watch-field.tsx";
import { DAYS } from "./when-words.ts";
import { comes, dayOf, timeOf, useWords } from "./words.ts";

interface Starts {
	readonly when: When;
	readonly zone: string;
}

type Kind = When["kind"] | HappeningKind | Watched["kind"];

const NO_READ = [] as const;
const WORKDAYS = DAYS.slice(0, 5);

/** The next times `starts` comes round, or why it can't. */
function useNext({ when, zone }: Starts): { readonly times: readonly number[]; readonly problem?: string } {
	const hold = useHeld(Making, {}, NO_READ);
	const making = hold.kind === "ready" ? hold.held.plain : undefined;
	const host = useHost();
	const [next, setNext] = useState<{ readonly times: readonly number[]; readonly problem?: string }>({ times: [] });
	const key = JSON.stringify(when);

	useEffect(() => {
		let live = true;
		const asked = JSON.parse(key) as When;

		if (making !== undefined) {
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

	return next;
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
	const inWords = starts.when.kind === "every" ? timeOf : dayOf;

	return first === undefined ? null : (
		<p className={styles["quiet"]}>{t("next", [comes(first, now, t), ...later.map(inWords)].join(", "))}</p>
	);
}

const tomorrow = (): string => {
	const day = new Date();
	day.setDate(day.getDate() + 1);

	return `${String(day.getFullYear())}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
};

/** The part of `start` that is a time. */
export const timeIn = (start: Starting): When | undefined => (isTime(start) ? start : undefined);

const kindOf = (start: Starting): Kind => (isHappening(start) ? happeningKind(start) : start.kind);

function starting(kind: Kind, before: Starting | undefined, other: WorkspaceId | undefined): Starting | undefined {
	const at = before !== undefined && "at" in before ? before.at : "08:00";

	switch (kind) {
		case "weekly":
			return { kind, days: WORKDAYS, at };
		case "monthly":
			return { kind, day: 1, at };
		case "every":
			return { kind, minutes: 60 };
		case "once":
			return { kind, date: tomorrow(), at };
		case "done":
		case "failed":
		case "asks":
			return { kind: "session", is: kind };
		case "routine":
			return other === undefined ? undefined : { kind, routine: other, is: "ended" };
		case "github":
			return { kind, repo: "", is: "opened" };
		case "lines":
			return { kind, command: "", minutes: 5 };
	}
}

export function StartsField({
	draft,
	onChange,
}: {
	readonly draft: Draft;
	readonly onChange: (starts: Starting[]) => void;
}): ReactNode {
	const t = useWords();
	const { starts, zone } = draft;
	const others = useRoutinesIn(draft.place).filter(({ routine }) => routine !== draft.routine);
	const timed = starts.some((start) => isTime(start) && start.kind !== "every");

	return (
		<div className={styles["starts"]} data-routine-starts={starts.length}>
			<div className={styles["fieldHead"]}>
				<b>{t("startsWhen")}</b>
				<Button
					hierarchy="tertiary"
					iconStart={<AddIcon />}
					onClick={() => {
						onChange([...starts, { kind: "weekly", days: WORKDAYS, at: "08:00" }]);
					}}
				>
					{t("addStart")}
				</Button>
			</div>
			{starts.length === 0 ? <p className={styles["quiet"]}>{t("onlyByHand")}</p> : null}
			{[...starts.entries()].map(([at, start]) => (
				<StartField
					key={at}
					onChange={(next) => {
						onChange(starts.map((each, index) => (index === at ? next : each)));
					}}
					onRemove={() => {
						onChange(starts.filter((_start, index) => index !== at));
					}}
					others={others}
					start={start}
					zone={zone}
				/>
			))}
			{timed ? <p className={styles["quiet"]}>{t("zoneIs", zone)}</p> : null}
		</div>
	);
}

function StartField({
	start,
	zone,
	others,
	onChange,
	onRemove,
}: {
	readonly start: Starting;
	readonly zone: string;
	readonly others: ReturnType<typeof useRoutinesIn>;
	readonly onChange: (start: Starting) => void;
	readonly onRemove: () => void;
}): ReactNode {
	const t = useWords();
	const [other] = others;
	const kind = kindOf(start);
	const when = timeIn(start);

	return (
		<div className={styles["item"]} data-routine-start={kind}>
			<div className={styles["itemHead"]}>
				<RowList>
					<PickRow<Kind>
						label={t("starts")}
						onPick={(next) => {
							onChange(starting(next, start, other?.routine) ?? start);
						}}
						options={[
							{ value: "weekly", label: t("startsWeekly") },
							{ value: "every", label: t("startsEvery") },
							{ value: "monthly", label: t("startsMonthly") },
							{ value: "once", label: t("startsOnce") },
							{ value: "done", label: t("startsDone") },
							{ value: "failed", label: t("startsFailed") },
							{ value: "asks", label: t("startsAsks") },
							{ value: "github", label: t("startsGithub") },
							{ value: "lines", label: t("startsLines") },
							...(other === undefined && kind !== "routine"
								? []
								: [{ value: "routine" as const, label: t("startsRoutine") }]),
						]}
						value={kind}
					/>
				</RowList>
				<IconButton aria-label={t("remove")} hierarchy="tertiary" onClick={onRemove}>
					<CloseIcon />
				</IconButton>
			</div>
			{start.kind === "routine" ? <HappeningField on={start} onChange={onChange} routines={others} /> : null}
			{isWatched(start) ? <WatchField onChange={onChange} watched={start} /> : null}
			{start.kind === "session" ? <p className={styles["quiet"]}>{t("sessionsHint")}</p> : null}
			{when === undefined ? null : <Details onChange={onChange} when={when} />}
			{when === undefined ? null : <NextTimes when={when} zone={zone} />}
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
