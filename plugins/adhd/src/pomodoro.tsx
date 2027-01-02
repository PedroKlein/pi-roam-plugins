// Rounds of work with a break after each. A sound and a line tell when one is over; only the person starts the next.
import { Button, Modal } from "@earendil-works/elanor-react";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useEffect, useRef } from "react";
import { Pacing, type Pomodoro } from "../contract.ts";
import { messages } from "../messages.ts";
import { chime } from "./chime.ts";
import { useEndFocus } from "./end-focus.ts";
import styles from "./focus.module.css";
import { type FocusHere, idOfRow, useAsked, useFocus, useSessions, useTimeLeft } from "./focus-here.ts";
import { FullPage, useStands } from "./focus-page.tsx";
import { BreakRoute } from "./focus-routes.ts";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";
import { Mind } from "./rest.tsx";

/** The choice of a pomodoro among those of a number of minutes. */
export const POMODORO = -1;

const MINUTE_MS = 60_000;
const ROUNDS = [1, 2, 3, 4] as const;
const LONG_REST = 15;
const MORE = 5;
const RANG = "pedroklein.adhd.rang";

/** The first round of the focus that begins at `since`. */
export function firstRound(since: EpochMs, work: number, rest: number): Pomodoro {
	return { focusedAt: since, work, rest, round: 1, isBreak: false, since, until: since + work * MINUTE_MS };
}

/** Minutes of the break after four rounds. */
export function longRest(rest: number): number {
	return Math.max(LONG_REST, rest);
}

function restAfter({ round, rest }: Pomodoro): number {
	return round === ROUNDS.length ? longRest(rest) : rest;
}

export function roundAfter({ round }: Pomodoro): number {
	return (round % ROUNDS.length) + 1;
}

type Move = () => Promise<unknown>;
type Lengths = Pick<Pomodoro, "work" | "rest">;

interface Moves {
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly takeBreak: Move;
	readonly addTime: Move;
	/** The round from its start, with the minutes as they are now. */
	readonly startAgain: Move;
	readonly endBreak: Move;
	readonly startRound: Move;
	readonly setMinutes: (minutes: Partial<Lengths>) => Promise<unknown>;
}

/** Moves the pomodoro on, also one that stands still since `pausedAt`. */
export function useMoves(pomodoro: Pomodoro, pausedAt?: number): Moves {
	const [, set] = usePreference(Pacing);
	const moving = useAction();
	/** Apart from `moving`, which refuses a move while minutes are still being saved. */
	const setting = useAction();
	/** Minutes set here that `pomodoro` doesn't have yet. */
	const ahead = useRef<Partial<Lengths>>({});

	useEffect(() => {
		const { work = pomodoro.work, rest = pomodoro.rest } = ahead.current;

		if (work === pomodoro.work && rest === pomodoro.rest) {
			ahead.current = {};
		}
	}, [pomodoro]);

	const latest = (): Pomodoro => ({ ...pomodoro, ...ahead.current });

	const move = async (next: Partial<Pomodoro>) =>
		moving.run(async (context) => set({ ...latest(), ...next }, context));

	return {
		pending: moving.pending,
		error: moving.error ?? setting.error,
		takeBreak: async () => {
			const since = Date.now();
			const moved = await move({ isBreak: true, since, until: since + restAfter(latest()) * MINUTE_MS });

			if (moved.kind === "done") {
				openModalRoute(BreakRoute);
			}
		},
		addTime: async () => move({ until: Math.max(pomodoro.until, pausedAt ?? Date.now()) + MORE * MINUTE_MS }),
		startAgain: async () => {
			const since = Date.now();

			return move({ since, until: since + latest().work * MINUTE_MS });
		},
		setMinutes: async (minutes) => {
			ahead.current = { ...ahead.current, ...minutes };

			const saved = await setting.overlap(async (context) => set(latest(), context));

			if (saved.kind === "failed") {
				ahead.current = {};
			}

			return saved;
		},
		endBreak: async () => move({ until: Date.now() }),
		startRound: async () => {
			const since = Date.now();

			return move({
				round: roundAfter(pomodoro),
				isBreak: false,
				since,
				until: since + latest().work * MINUTE_MS,
			});
		},
	};
}

/** Rings once when a round or a break is over, however many pages are open. */
export function Bell(): null {
	const [here] = useFocus();
	const until = here?.clock.pausedAt === undefined ? here?.pomodoro?.until : undefined;

	useEffect(() => {
		if (until === undefined || until <= Date.now()) {
			return undefined;
		}

		const timer = setTimeout(() => {
			// A page nobody has pressed anything on stays silent, and leaves the sound to another.
			if (navigator.userActivation.hasBeenActive && localStorage.getItem(RANG) !== String(until)) {
				localStorage.setItem(RANG, String(until));
				chime();
			}
		}, until - Date.now());

		return () => {
			clearTimeout(timer);
		};
	}, [until]);

	return null;
}

interface MinutesProps {
	readonly work: number;
	readonly rest: number;
	readonly onWork: (minutes: number) => void;
	readonly onRest: (minutes: number) => void;
	readonly line: string;
}

/** How long the rounds and breaks take. */
export function Minutes({ work, rest, onWork, onRest, line }: MinutesProps): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["minutes"]}>
			<Count label={t("minOfWork")} max={180} onChange={onWork} value={work} />
			<Count label={t("minBreak")} max={60} onChange={onRest} value={rest} />
			<p>{line}</p>
		</div>
	);
}

function Count(props: {
	readonly label: string;
	readonly value: number;
	readonly max: number;
	readonly onChange: (value: number) => void;
}): ReactNode {
	const { label, value, max, onChange } = props;

	return (
		<label>
			<input
				defaultValue={value}
				max={max}
				min={1}
				onChange={({ currentTarget }) => {
					if (currentTarget.validity.valid) {
						onChange(currentTarget.valueAsNumber);
					}
				}}
				required
				type="number"
			/>
			{label}
		</label>
	);
}

/** The rounds of four, those done filled. */
export function Rounds({ pomodoro, isOver }: { readonly pomodoro: Pomodoro; readonly isOver: boolean }): ReactNode {
	const { t } = useMessages(messages);
	const { round, isBreak } = pomodoro;
	const done = isBreak || isOver ? round : round - 1;

	return (
		<span aria-label={t("roundOf", round)} className={styles["rounds"]} data-done={done} role="img">
			{ROUNDS.map((each) => (
				<i data-round={lookOfRound(each, done, round)} key={each} />
			))}
		</span>
	);
}

function lookOfRound(each: number, done: number, round: number): string {
	if (each <= done) {
		return "done";
	}

	return each === round ? "now" : "";
}

/** Above the message box: what comes now that a round or a break is over, and the way back into a break. */
export function RoundLine({ here }: { readonly here: FocusHere }): ReactNode {
	const { t } = useMessages(messages);
	const left = useTimeLeft(here);

	return here.pomodoro === undefined || left === undefined || (left.minutes > 0 && !here.pomodoro.isBreak) ? null : (
		<div className={styles["elsewhere"]} data-round-line="">
			{here.pomodoro.isBreak ? (
				<span>{left.minutes === 0 ? t("breakIsOver") : t("onBreak", left.minutes)}</span>
			) : (
				<span>
					<b>{t("areUp", Math.round((here.pomodoro.until - here.pomodoro.since) / MINUTE_MS))}</b> {t("piGoesOn")}
				</span>
			)}
			<RoundActs pomodoro={here.pomodoro} />
		</div>
	);
}

function RoundActs({ pomodoro }: { readonly pomodoro: Pomodoro }): ReactNode {
	const { t } = useMessages(messages);
	const { pending, error, takeBreak, addTime, startRound } = useMoves(pomodoro);

	return (
		<>
			<ErrorLine text={error} />
			<Button
				density="compact"
				hierarchy="primary"
				onClick={() => void (pomodoro.isBreak ? startRound() : takeBreak())}
				pending={pending}
			>
				{pomodoro.isBreak ? t("startRound", roundAfter(pomodoro)) : t("takeBreak", restAfter(pomodoro))}
			</Button>
			{pomodoro.isBreak ? null : (
				<Button density="compact" disabled={pending} hierarchy="tertiary" onClick={() => void addTime()}>
					{t("fiveMore")}
				</Button>
			)}
		</>
	);
}

/** The break, and once it is over what comes next. */
export function BreakPage({ close }: ModalRouteProps): ReactNode {
	const [here] = useFocus();
	const isBreak = here?.pomodoro?.isBreak === true;
	const wasBreak = useRef(false);

	useEffect(() => {
		if (wasBreak.current && !isBreak) {
			close();
		}

		wasBreak.current = isBreak;
	}, [isBreak, close]);

	return (
		<FullPage close={close} name="break">
			{isBreak ? <Break here={here} pomodoro={here.pomodoro} /> : null}
		</FullPage>
	);
}

function Break({ here, pomodoro }: { readonly here: FocusHere; readonly pomodoro: Pomodoro }): ReactNode {
	const { t } = useMessages(messages);
	const minutes = useTimeLeft(here)?.minutes ?? 0;
	const { pending, error, endBreak, startRound } = useMoves(pomodoro);
	const ending = useEndFocus(here);
	const next = roundAfter(pomodoro);

	return (
		<div className={styles["rest"]} data-break={minutes === 0 ? "over" : ""}>
			<Rounds isOver={minutes === 0} pomodoro={pomodoro} />
			<Modal.Title>{minutes === 0 ? t("readyFor", next) : t("minutesOfBreak", minutes)}</Modal.Title>
			<p>{t(minutes === 0 ? "clockWaits" : "standUp")}</p>
			{minutes === 0 ? <Next here={here} /> : <Mind />}
			<ErrorLine text={error ?? ending.error} />
			{minutes === 0 ? (
				<span className={styles["beginActs"]}>
					<Button data-begin-start="" hierarchy="primary" onClick={() => void startRound()} pending={pending}>
						{t("startRound", next)}
					</Button>
					<Button hierarchy="tertiary" onClick={() => void ending.end(false)} pending={ending.pending}>
						{t("stopForNow")}
					</Button>
				</span>
			) : (
				<Button hierarchy="secondary" onClick={() => void endBreak()} pending={pending}>
					{t("backEarly")}
				</Button>
			)}
		</div>
	);
}

function Next({ here: { focus, goal } }: { readonly here: FocusHere }): ReactNode {
	const { t } = useMessages(messages);
	const stands = useStands();
	const requests = useAsked();
	const row = useSessions()?.find((each) => focus.sessions.includes(idOfRow(each)));
	const asks = requests.find(({ workspace }) => workspace === row?.row);
	const step = goal.steps.find(({ done }) => !done);

	return (
		<div className={`${paper["paper"] ?? ""} ${styles["mind"] ?? ""} ${styles["nextUp"] ?? ""}`}>
			<small>{t("nextIs")}</small>
			<b>{step?.text ?? textOf(goal.parts)}</b>
			{row === undefined ? null : <small>{stands(row, asks)}</small>}
		</div>
	);
}
