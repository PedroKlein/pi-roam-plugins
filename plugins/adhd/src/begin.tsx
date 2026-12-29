// Starting a focus: what the person wants done, with which sessions and for how long, and the notes of those that get
// parked meanwhile.
import { Button, Modal, SegmentedControl } from "@earendil-works/elanor-react";
import { type Context, epochNow, type SelectionRow, type SessionId, uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	CloseSmallIcon,
	ErrorLine,
	Menu,
	useAction,
	useLinks,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { type ModalRouteProps, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useState } from "react";
import type { Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { type DeskHere, useDesk } from "./desk-here.ts";
import styles from "./focus.module.css";
import { idOfRow, type ParkingHere, toPark, useAsked, useFocus, useParking, useSessions } from "./focus-here.ts";
import { useStands, Words } from "./focus-page.tsx";
import { givenStart } from "./focus-routes.ts";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";
import { useFrom, useSessionHere } from "./session-here.ts";
import { useNoted, useWriteNotes } from "./standings.ts";

const MINUTE_MS = 60_000;
const TIMES = [0, 25, 50] as const;
const SESSIONS_MAX = 20;

/** The page that starts a focus. */
export function BeginPage({ close }: ModalRouteProps): ReactNode {
	const { t } = useMessages(messages);
	const { ref } = useOverlayCommandScope();
	const desk = useDesk();
	const parking = useParking();
	const rows = useSessions();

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
						{desk === undefined || parking === undefined || rows === undefined ? null : (
							<Begin close={close} desk={desk} parking={parking} rows={rows} />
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
	readonly rows: readonly SelectionRow[];
}): ReactNode {
	const { close, desk, parking, rows } = props;
	const { t } = useMessages(messages);
	const [given] = useState(givenStart);
	const [, setFocus] = useFocus();
	const here = useSessionHere();
	const links = useLinks();
	const starting = useAction();
	const known = useNoted();
	const requests = useAsked();
	const { now } = desk;

	const [picked, setPicked] = useState<readonly SessionId[] | undefined>(given && [given.session]);
	const [text, setText] = useState(given?.goal ?? (now === undefined ? "" : textOf(now.parts)));
	const [written, setWritten] = useState<readonly Step[]>();
	const [minutes, setMinutes] = useState<number>(50);
	const [words, setWords] = useState<ReadonlyMap<SessionId, string>>(new Map());

	const [left, setLeft] = useState<readonly SessionId[]>([]);

	const sessions = picked ?? (here === undefined ? [] : [here.session]);
	const from = useFrom(sessions[0]);
	const goal = text.trim();
	const isNow = now !== undefined && goal === textOf(now.parts).trim();
	const steps = written ?? (isNow ? now.steps : []);
	const parked = toPark(rows, sessions, requests).filter((row) => !left.includes(idOfRow(row)));
	useWriteNotes(parked);

	const wordsOf = (session: SessionId) =>
		words.get(session) ?? parking.parked.find((each) => each.session === session)?.words ?? "";

	const start = async (context: Context) => {
		const { send } = desk;
		const id = isNow ? now.id : uuidv7();

		if (!isNow) {
			await send.keep({ id, drawer: "todo", parts: [goal], from: from ?? null }, context);
			await send.focus({ id }, context);
		}

		await send.plan({ id, steps: [...steps] }, context);
		await parking.send.take({ sessions: [...sessions] }, context);

		await parking.send.park({ sessions: parked.map((row) => ({ session: idOfRow(row), name: row.name })) }, context);

		for (const row of parked) {
			const session = idOfRow(row);
			const own = words.get(session);

			if (own === undefined) {
				continue;
			}

			await parking.send.say({ session, words: own }, context);
		}

		const since = epochNow();
		const until = minutes === 0 ? null : since + minutes * MINUTE_MS;
		await setFocus({ todo: id, sessions: [...sessions], since, until }, context);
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
					const [first] = sessions;

					if (first !== undefined && (here === undefined || !sessions.includes(here.session))) {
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
					<InSessions onChange={setPicked} rows={rows} sessions={sessions} />
				</div>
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
				</SegmentedControl.Root>
				<ErrorLine text={starting.error} />
				<div className={styles["beginActs"]}>
					<Button
						data-begin-start=""
						disabled={goal === ""}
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
						const session = idOfRow(row);

						return (
							<ToPark
								isWriting={!known.has(session)}
								key={session}
								onLeave={() => {
									setLeft([...left, session]);
								}}
								onWords={(own) => {
									setWords(new Map(words).set(session, own));
								}}
								row={row}
								words={wordsOf(session)}
							/>
						);
					})}
				</ul>
			</section>
		</form>
	);
}

function ToPark(props: {
	readonly row: SelectionRow;
	readonly isWriting: boolean;
	readonly words: string;
	readonly onWords: (words: string) => void;
	readonly onLeave: () => void;
}): ReactNode {
	const { row, isWriting, words, onWords, onLeave } = props;
	const { t } = useMessages(messages);
	const session = idOfRow(row);
	const standing = useNoted().get(session)?.standing;
	const asks = useAsked().find(({ workspace }) => workspace === row.row);
	const stands = useStands();

	return (
		<li data-to-park={isWriting ? "writing" : ""}>
			<b>{row.name}</b>
			<button aria-label={t("leaveOut", row.name)} className={styles["drop"]} onClick={onLeave} type="button">
				<CloseSmallIcon />
			</button>
			{standing ? <span>{standing.wanted}</span> : null}
			<small>{standing?.stands ?? (isWriting ? t("writingStanding") : stands(row, asks))}</small>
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

function InSessions(props: {
	readonly rows: readonly SelectionRow[];
	readonly sessions: readonly SessionId[];
	readonly onChange: (sessions: readonly SessionId[]) => void;
}): ReactNode {
	const { rows, sessions, onChange } = props;
	const { t } = useMessages(messages);
	const menu = usePopup();
	const others = rows.filter((row) => !sessions.includes(idOfRow(row))).slice(0, SESSIONS_MAX);

	return (
		<p className={styles["inSessions"]}>
			<span>{t("inSessions")}</span>
			{sessions.map((session) => {
				const name = rows.find((row) => idOfRow(row) === session)?.name ?? "";

				return (
					<span data-in-session="" key={session}>
						{name}
						{sessions.length === 1 ? null : (
							<button
								aria-label={t("leaveOut", name)}
								className={styles["drop"]}
								onClick={() => {
									onChange(sessions.filter((each) => each !== session));
								}}
								type="button"
							>
								<CloseSmallIcon />
							</button>
						)}
					</span>
				);
			})}
			{others.length === 0 || sessions.length === SESSIONS_MAX ? null : (
				<Menu.Root popup={menu}>
					<Menu.Trigger render={<button className={styles["ink"]} type="button" />}>
						{t("addSession")}
					</Menu.Trigger>
					<Menu.Portal>
						<Menu.Positioner align="start" sideOffset={4}>
							<Menu.Popup>
								{others.map((row) => (
									<Menu.Item
										key={row.row}
										onClick={() => {
											onChange([...sessions, idOfRow(row)]);
										}}
									>
										{row.name}
									</Menu.Item>
								))}
							</Menu.Popup>
						</Menu.Positioner>
					</Menu.Portal>
				</Menu.Root>
			)}
		</p>
	);
}
