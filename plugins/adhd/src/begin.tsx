// Starting a focus: what the person wants done, with which sessions and for how long, and the notes of those that get
// parked meanwhile.
import { Button, Modal, SegmentedControl } from "@earendil-works/elanor-react";
import {
	type Context,
	epochNow,
	type RequestView,
	type SelectionRow,
	type SessionId,
	uuidv7,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { CloseSmallIcon, ErrorLine, useAction, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Most, Pacing, type Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { type DeskHere, useDesk } from "./desk-here.ts";
import styles from "./focus.module.css";
import {
	idOfRow,
	leftOut,
	PARKED_MAX,
	type ParkingHere,
	toPark,
	useAsked,
	useFocus,
	useParking,
	useSessions,
} from "./focus-here.ts";
import { NoNote, useStands, Words } from "./focus-page.tsx";
import { givenStart } from "./focus-routes.ts";
import { toDraft } from "./mailbox.ts";
import { useNewSession } from "./new-session.ts";
import paper from "./notes.module.css";
import { ParkMore } from "./park-more.tsx";
import { textOf } from "./parts.ts";
import { type PlaceHere, usePlaces } from "./places-here.ts";
import { firstRound, longRest, Minutes, POMODORO } from "./pomodoro.tsx";
import { useFrom, useSessionHere, useShown } from "./session-here.ts";
import { type Noted, useNoted, useWriteNotes } from "./standings.ts";
import { NEW, type Pick, Where } from "./where-to-work.tsx";

const MINUTE_MS = 60_000;
const TIMES = [0, 25, 50] as const;

/** The page that starts a focus. */
export function BeginPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const { ref } = useOverlayCommandScope();
	const desk = useDesk();
	const parking = useParking();
	const rows = useSessions();
	const places = usePlaces();

	return (
		<Modal.Root
			onOpenChange={(open) => {
				if (!open) {
					close();
				}
			}}
			open
		>
			<Modal.Portal>
				<Modal.Backdrop />
				<Modal.Viewport>
					<Modal.Popup aria-label={t("focus")} className={styles["begin"]} data-begin="" ref={ref}>
						{desk === undefined || parking === undefined || rows === undefined || places === undefined ? null : (
							<Begin close={close} desk={desk} parking={parking} places={places} rows={rows} />
						)}
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}

function Begin(props: {
	readonly close: () => void;
	readonly desk: DeskHere;
	readonly parking: ParkingHere;
	readonly places: readonly PlaceHere[];
	readonly rows: readonly SelectionRow[];
}): ReactNode {
	const { close, desk, parking, places, rows } = props;
	const { t } = useMessages(messages);
	const [given] = useState(givenStart);
	const [, setFocus] = useFocus();
	const [pacing, setPacing] = usePreference(Pacing);
	const here = useSessionHere();
	const shown = useShown();
	const links = useLinks();
	const starting = useAction();
	const known = useNoted();
	const requests = useAsked();
	const { now } = desk;
	const wanted = useRef<HTMLTextAreaElement>(null);

	useEffect(() => {
		wanted.current?.focus();
	}, []);

	/** `undefined` for what is on the page. */
	const [picked, setPicked] = useState<readonly Pick[] | undefined>(given && [given.session]);
	const [most] = usePreference(Most);
	const [inPlace, setInPlace] = useState<WorkspaceId>();
	const [text, setText] = useState(given?.goal ?? (now === undefined ? "" : textOf(now.parts)));
	const [written, setWritten] = useState<readonly Step[]>();
	const [minutes, setMinutes] = useState<number>(50);
	const [work, setWork] = useState(pacing?.work ?? 25);
	const [rest, setRest] = useState(pacing?.rest ?? 5);
	const [words, setWords] = useState<ReadonlyMap<SessionId, string>>(new Map());
	const [left, setLeft] = useState<readonly SessionId[]>([]);
	const [added, setAdded] = useState<readonly SessionId[]>([]);

	const picks = (picked ?? [here?.session ?? NEW]).slice(0, most);
	const sessions = picks.flatMap((pick) => (pick === NEW ? [] : pick));
	const around = rows.find(({ row }) => row === shown)?.parent ?? shown;
	const near = [inPlace, around, ...rows.map(({ parent }) => parent)];
	const place = near.map((id) => places.find((each) => each.place === id)).find((found) => found) ?? places[0];
	const make = useNewSession(picks.includes(NEW) ? place?.place : undefined);
	/** The session a first try made, so that a second one doesn't make another. */
	const made = useRef<{ readonly place: WorkspaceId; readonly id: SessionId }>(undefined);
	const from = useFrom(sessions[0]);
	const goal = text.trim();
	const isNow = now !== undefined && goal === textOf(now.parts).trim();
	const steps = written ?? (isNow ? now.steps : []);

	const parked = [
		...toPark(rows, sessions, requests).filter((row) => !left.includes(idOfRow(row))),
		...rows.filter((row) => added.includes(idOfRow(row)) && !sessions.includes(idOfRow(row))),
	];

	const others = leftOut(rows, sessions, parked);
	useWriteNotes(parked, requests);

	const wordsOf = (of: SessionId) => words.get(of) ?? parking.parked.find((each) => each.session === of)?.words ?? "";

	const sessionIn = async (at: WorkspaceId, context: Context) => {
		if (made.current?.place !== at) {
			made.current = { place: at, id: await make(context) };
		}

		return made.current.id;
	};

	const start = async (context: Context): Promise<readonly SessionId[]> => {
		const { send } = desk;
		const id = isNow ? now.id : uuidv7();

		const fresh = picks.includes(NEW) && place !== undefined ? await sessionIn(place.place, context) : undefined;
		const on = picks.flatMap((pick) => (pick === NEW ? (fresh ?? []) : pick));

		if (!isNow) {
			await send.keep({ id, drawer: "todo", parts: [goal], from: from ?? null }, context);
			await send.focus({ id }, context);
		}

		await send.plan({ id, steps: [...steps] }, context);
		await parking.send.take({ sessions: on }, context);

		await parking.send.park({ sessions: parked.map((row) => ({ session: idOfRow(row), name: row.name })) }, context);

		for (const row of parked) {
			const parkedOne = idOfRow(row);
			const own = words.get(parkedOne);

			if (own === undefined) {
				continue;
			}

			await parking.send.say({ session: parkedOne, words: own }, context);
		}

		const since = epochNow();

		if (minutes === POMODORO) {
			await setPacing(firstRound(since, work, rest), context);
		}

		// The rounds have an end each, the focus around them has none.
		const until = minutes <= 0 ? null : since + minutes * MINUTE_MS;
		await setFocus({ todo: id, sessions: on, since, until }, context);

		if (fresh !== undefined) {
			toDraft.give(fresh, goal);
		}

		return on;
	};

	return (
		<form
			onSubmit={(event) => {
				event.preventDefault();

				if (goal === "") {
					return;
				}

				void starting.run(start).then((done) => {
					if (done.kind !== "done") {
						return;
					}

					close();

					const [first] = done.value;

					if (first !== undefined && !done.value.some((each) => each === here?.session)) {
						links.open({ kind: "workspace", workspace: first });
					}
				});
			}}
		>
			<div className={styles["want"]}>
				<div className={`${paper["paper"] ?? ""} ${styles["sheet"] ?? ""}`}>
					<label>
						<span>{t("wantDone")}</span>
						<textarea
							data-goal=""
							ref={wanted}
							maxLength={1000}
							onChange={(event) => {
								setText(event.currentTarget.value.replaceAll("\n", " "));
							}}
							onKeyDown={(event) => {
								if (event.key === "Enter" && !event.nativeEvent.isComposing) {
									event.preventDefault();
									event.currentTarget.form?.querySelector<HTMLElement>("[data-small-step]")?.focus();
								}
							}}
							rows={1}
							value={text}
						/>
					</label>
					<SmallSteps onChange={setWritten} steps={steps} />
				</div>
				<Where
					first={given?.session ?? here?.session}
					onPick={(next) => {
						setPicked(next);
					}}
					most={most}
					onPlace={setInPlace}
					picks={picks}
					place={place}
					places={places}
					rows={rows}
				/>
				<div className={styles["howLong"]}>
					<SegmentedControl.Root
						aria-label={t("howLong")}
						className={styles["times"]}
						onValueChange={([next]) => {
							if (next !== undefined) {
								setMinutes(Number(next));
							}
						}}
						value={[String(minutes)]}
					>
						{TIMES.map((time) => (
							<SegmentedControl.Item key={time} value={String(time)}>
								{time === 0 ? t("untilIStop") : t("minutes", time)}
							</SegmentedControl.Item>
						))}
						<SegmentedControl.Item value={String(POMODORO)}>{t("pomodoro")}</SegmentedControl.Item>
					</SegmentedControl.Root>
					{minutes === POMODORO ? (
						<Minutes
							line={t("longBreak", longRest(rest))}
							onRest={setRest}
							onWork={setWork}
							rest={rest}
							work={work}
						/>
					) : null}
				</div>
				<ErrorLine text={starting.error} />
				<div className={styles["beginActs"]}>
					<Button
						data-begin-start=""
						disabled={goal === "" || picks.length === 0 || (picks.includes(NEW) && place === undefined)}
						hierarchy="primary"
						pending={starting.pending}
						type="submit"
					>
						{t("start")}
					</Button>
					<Button hierarchy="tertiary" onClick={close}>
						{t("cancel")}
					</Button>
				</div>
			</div>
			<section className={styles["toPark"]}>
				<h2>{t("getParked")}</h2>
				<p>{t(parked.length === 0 ? "nothingToPark" : "agentsGoOn")}</p>
				<ul>
					{parked.map((row) => {
						const each = idOfRow(row);

						return (
							<ToPark
								asks={requests.find(({ workspace }) => workspace === row.row)}
								noted={known.get(each)}
								key={each}
								onLeave={() => {
									setLeft([...left, each]);
									setAdded(added.filter((one) => one !== each));
								}}
								onWords={(own) => {
									setWords(new Map(words).set(each, own));
								}}
								row={row}
								words={wordsOf(each)}
							/>
						);
					})}
				</ul>
				{others.length === 0 ? null : (
					<ParkMore
						left={left}
						max={PARKED_MAX - parked.length}
						onPark={(more) => {
							setLeft(left.filter((each) => !more.includes(each)));
							setAdded([...added, ...more]);
						}}
						rows={others}
					/>
				)}
			</section>
		</form>
	);
}

function ToPark(props: {
	readonly row: SelectionRow;
	/** `undefined` while its note is being written. */
	readonly noted: Noted | undefined;
	/** What its session asks the person. */
	readonly asks: RequestView | undefined;
	readonly words: string;
	readonly onWords: (words: string) => void;
	readonly onLeave: () => void;
}): ReactNode {
	const { row, noted, asks, words, onWords, onLeave } = props;
	const { t } = useMessages(messages);
	const session = idOfRow(row);
	const standing = noted?.standing;
	const stands = useStands();

	return (
		<li data-to-park={noted === undefined ? "writing" : ""}>
			<b>{row.name}</b>
			<button aria-label={t("leaveOut", row.name)} className={styles["drop"]} onClick={onLeave} type="button">
				<CloseSmallIcon />
			</button>
			{standing ? <span>{standing.wanted}</span> : null}
			<small>{standing?.stands ?? (noted === undefined ? t("writingStanding") : stands(row, asks))}</small>
			{noted?.standing === null ? <NoNote noted={noted} session={session} /> : null}
			<Words name={row.name} onWords={onWords} words={words} />
		</li>
	);
}

function SmallSteps(props: {
	readonly steps: readonly Step[];
	readonly onChange: (steps: readonly Step[]) => void;
}): ReactNode {
	const { steps, onChange } = props;
	const { t } = useMessages(messages);
	const [text, setText] = useState("");

	const add = () => {
		if (text.trim() !== "") {
			onChange([...steps, { id: uuidv7(), text: text.trim(), done: false }]);
			setText("");
		}
	};

	return (
		<ul className={styles["steps"]}>
			{steps.map((step) => (
				<li data-step={step.done ? "done" : ""} key={step.id}>
					<span className={styles["dot"]} />
					<span>{step.text}</span>
					<button
						aria-label={`${t("remove")}: ${step.text}`}
						className={styles["drop"]}
						onClick={() => {
							onChange(steps.filter(({ id }) => id !== step.id));
						}}
						type="button"
					>
						<CloseSmallIcon />
					</button>
				</li>
			))}
			<li>
				<input
					aria-label={t("addSmallStep")}
					data-small-step=""
					maxLength={1000}
					onBlur={add}
					onChange={(event) => {
						setText(event.currentTarget.value);
					}}
					onKeyDown={(event) => {
						if (event.key === "Enter" && !event.nativeEvent.isComposing && text.trim() !== "") {
							event.preventDefault();
							add();
						}
					}}
					placeholder={t("addSmallStep")}
					value={text}
				/>
			</li>
		</ul>
	);
}
