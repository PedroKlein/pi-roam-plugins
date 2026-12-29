// A todo on the Desk: the one being done now, those that are next, their small steps, and what can be done with one.
import { Button, Checkbox, IconButton } from "@earendil-works/elanor-react";
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	CalendarMonthIcon,
	CheckIcon,
	DeleteIcon,
	ErrorLine,
	KeepIcon,
	Menu,
	MoreHorizIcon,
	OpenInNewIcon,
	SheetFrame,
	StepsIcon,
	TaskAltIcon,
	UndoIcon,
	useAction,
	useLinks,
	useMessages,
	usePopup,
	useSheet,
	VisibilityIcon,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ReactNode, useState } from "react";
import type { Drawer, Kept, Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { dayName, daysAfter, mondayAfter, useToday } from "./days.ts";
import styles from "./desk.module.css";
import type { DeskHere } from "./desk-here.ts";
import paper from "./notes.module.css";
import { textOf } from "./parts.ts";
import { StartSession } from "./start-session.tsx";

type Acting = ReturnType<typeof useAction>;

interface TodoProps {
	readonly desk: DeskHere;
	readonly kept: Kept;
}

/** The todo being done now. */
export function Now({ desk, kept }: TodoProps): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const sheet = useSheet();
	const links = useLinks();
	const { from, steps } = kept;

	return (
		<section aria-label={t("now")} className={`${paper["paper"] ?? ""} ${styles["now"] ?? ""}`} data-now="">
			<Tick acting={acting} desk={desk} kept={kept} />
			<div className={styles["said"]}>
				<p>{textOf(kept.parts)}</p>
				<small>
					{steps.length > 0 ? <StepsDone steps={steps} /> : null}
					{steps.length === 0 && from !== null ? t("fromSession", from.name, from.place) : null}
				</small>
				<ErrorLine text={acting.error} />
				<Steps desk={desk} kept={kept} />
				<span className={styles["acts"]}>
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							sheet.open("start");
						}}
					>
						{t("startSession")}
					</Button>
					{from === null ? null : (
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								links.open({ kind: "workspace", workspace: from.session });
							}}
						>
							{t("openSession", from.name)}
						</Button>
					)}
					<Button
						density="compact"
						hierarchy="tertiary"
						onClick={() => void acting.run(async (context) => desk.send.focus({ id: null }, context))}
						pending={acting.pending}
					>
						{t("notNow")}
					</Button>
				</span>
			</div>
			{sheet.isOpen("start") ? (
				<StartWith
					close={() => {
						sheet.close();
					}}
					kept={kept}
				/>
			) : null}
		</section>
	);
}

/** A todo that is next, or done. */
export function Row({ desk, kept }: TodoProps): ReactNode {
	const { t } = useMessages(messages);
	const acting = useAction();
	const [isOpen, setOpen] = useState(false);
	const { from, doneAt, steps } = kept;

	return (
		<li className={styles["row"]} data-todo={doneAt === null ? "" : "done"}>
			<Tick acting={acting} desk={desk} kept={kept} />
			<div className={styles["said"]}>
				<p>{textOf(kept.parts)}</p>
				<small>
					{steps.length === 0 ? null : (
						<>
							<button
								aria-expanded={isOpen}
								onClick={() => {
									setOpen(!isOpen);
								}}
								type="button"
							>
								<StepsDone steps={steps} />
							</button>
							{" · "}
						</>
					)}
					{from === null ? <TimeAgo at={doneAt ?? kept.keptAt} /> : t("fromSession", from.name, from.place)}
				</small>
				<ErrorLine text={acting.error} />
				{isOpen ? <Steps desk={desk} kept={kept} /> : null}
			</div>
			<DeskMenu
				acting={acting}
				desk={desk}
				kept={kept}
				onSteps={() => {
					setOpen(true);
				}}
			/>
		</li>
	);
}

function StepsDone({ steps }: { readonly steps: readonly Step[] }): ReactNode {
	const { t } = useMessages(messages);

	return t("stepsDone", steps.filter(({ done }) => done).length, steps.length);
}

function Steps({ desk, kept: { id, steps } }: TodoProps): ReactNode {
	const { t } = useMessages(messages);
	const planning = useAction();
	const [text, setText] = useState("");
	const current = steps.find(({ done }) => !done);

	const plan = async (next: readonly Step[]) =>
		planning.run(async (context) => desk.send.plan({ id, steps: [...next] }, context));

	const add = async () => {
		const done = await plan([...steps, { id: uuidv7(), text: text.trim(), done: false }]);

		if (done.kind === "done") {
			setText("");
		}
	};

	return (
		<ul className={styles["steps"]} data-steps="">
			{steps.map((step) => (
				<li data-step={lookOf(step, current)} key={step.id}>
					<Checkbox.Root
						aria-label={t("finish", step.text.slice(0, 80))}
						checked={step.done}
						className={styles["tick"]}
						disabled={planning.pending}
						onCheckedChange={(done) =>
							void plan(steps.map((each) => (each.id === step.id ? { ...each, done } : each)))
						}
					>
						<CheckIcon />
					</Checkbox.Root>
					<p>{step.text}</p>
					<IconButton
						aria-label={`${t("remove")}: ${step.text.slice(0, 80)}`}
						density="compact"
						disabled={planning.pending}
						hierarchy="tertiary"
						onClick={() => void plan(steps.filter((each) => each.id !== step.id))}
					>
						<DeleteIcon />
					</IconButton>
				</li>
			))}
			<li>
				<form
					onSubmit={(event) => {
						event.preventDefault();
						if (text.trim() !== "" && !planning.pending) {
							void add();
						}
					}}
				>
					<input
						aria-label={t("addStep")}
						data-add-step=""
						maxLength={1000}
						onChange={(event) => {
							setText(event.currentTarget.value);
						}}
						placeholder={t("addStep")}
						value={text}
					/>
				</form>
			</li>
			<ErrorLine text={planning.error} />
		</ul>
	);
}

/** How a step is drawn: done, the one to do now, or neither. */
export function lookOf(step: Step, current: Step | undefined): string {
	if (step.done) {
		return "done";
	}

	return step === current ? "current" : "";
}

function Tick({ desk, kept, acting }: TodoProps & { readonly acting: Acting }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<Checkbox.Root
			aria-label={t("finish", textOf(kept.parts).slice(0, 80))}
			checked={kept.doneAt !== null}
			className={styles["tick"]}
			disabled={acting.pending}
			onCheckedChange={(done) =>
				void acting.run(async (context) => desk.send.finish({ id: kept.id, done }, context))
			}
		>
			<CheckIcon />
		</Checkbox.Root>
	);
}

/** The ⋯ menu of something on the Desk. */
export function DeskMenu(props: TodoProps & { readonly acting: Acting; readonly onSteps?: () => void }): ReactNode {
	const { desk, kept, acting, onSteps } = props;
	const { t } = useMessages(messages);
	const menu = usePopup();
	const sheet = useSheet();
	const links = useLinks();
	const [isPicking, setPicking] = useState(false);
	const { id, drawer, from, doneAt, day } = kept;
	const isOpenTodo = drawer === "todo" && doneAt === null;

	const move = (to: Drawer, on: string | null) => () =>
		void acting.run(async (context) => desk.send.move({ id, drawer: to, day: on }, context));

	const close = () => {
		sheet.close();
	};

	return (
		<>
			<Menu.Root
				popup={{
					...menu,
					onOpenChange: (open, details) => {
						setPicking(false);
						menu.onOpenChange(open, details);
					},
				}}
			>
				<Menu.Trigger
					render={
						<IconButton
							aria-label={t("more", textOf(kept.parts).slice(0, 80))}
							density="compact"
							disabled={acting.pending}
							hierarchy="tertiary"
						>
							<MoreHorizIcon />
						</IconButton>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						{isPicking ? (
							<Menu.Popup>
								<Days
									move={move}
									pick={() => {
										sheet.open("day");
									}}
								/>
							</Menu.Popup>
						) : (
							<Menu.Popup>
								{isOpenTodo ? (
									<>
										<Menu.Item
											icon={<KeepIcon />}
											onClick={() => void acting.run(async (context) => desk.send.focus({ id }, context))}
										>
											{t("makeNow")}
										</Menu.Item>
										{onSteps === undefined ? null : (
											<Menu.Item icon={<StepsIcon />} onClick={onSteps}>
												{t("addSteps")}
											</Menu.Item>
										)}
										{day === null ? null : (
											<Menu.Item icon={<VisibilityIcon />} onClick={move("todo", null)}>
												{t("bringBackNow")}
											</Menu.Item>
										)}
										<Menu.Item
											closeOnClick={false}
											icon={<CalendarMonthIcon />}
											onClick={() => {
												setPicking(true);
											}}
										>
											{t("bringBack")}
										</Menu.Item>
									</>
								) : null}
								<Menu.Item
									icon={<AddIcon />}
									onClick={() => {
										sheet.open("start");
									}}
								>
									{t("startWithIt")}
								</Menu.Item>
								{from === null ? null : (
									<Menu.Item
										icon={<OpenInNewIcon />}
										onClick={() => {
											links.open({ kind: "workspace", workspace: from.session });
										}}
									>
										{t("openSession", from.name)}
									</Menu.Item>
								)}
								{doneAt === null ? (
									<Menu.Item
										icon={drawer === "todo" ? <UndoIcon /> : <TaskAltIcon />}
										onClick={move(drawer === "todo" ? "remember" : "todo", null)}
									>
										{t(drawer === "todo" ? "toRemember" : "toTodo")}
									</Menu.Item>
								) : null}
								<Menu.Item
									icon={<DeleteIcon />}
									onClick={() => void acting.run(async (context) => desk.send.remove({ id }, context))}
								>
									{t("remove")}
								</Menu.Item>
							</Menu.Popup>
						)}
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{sheet.isOpen("start") ? <StartWith close={close} kept={kept} /> : null}
			{sheet.isOpen("day") ? <PickDay close={close} pick={(on) => move("todo", on)} /> : null}
		</>
	);
}

type Move = (to: Drawer, on: string) => () => void;

/** The days a todo can come back on. */
function Days({ move, pick }: { readonly move: Move; readonly pick: () => void }): ReactNode {
	const { t, locale } = useMessages(messages);
	const today = useToday();
	const tomorrow = daysAfter(today, 1);
	const monday = mondayAfter(today);
	const inAWeek = daysAfter(today, 7);

	return (
		<>
			<Menu.Item onClick={move("todo", tomorrow)}>{t("tomorrow")}</Menu.Item>
			{monday === tomorrow || monday === inAWeek ? null : (
				<Menu.Item onClick={move("todo", monday)}>{dayName(monday, today, locale)}</Menu.Item>
			)}
			<Menu.Item onClick={move("todo", inAWeek)}>{t("inAWeek")}</Menu.Item>
			<Menu.Item onClick={pick}>{t("pickADay")}</Menu.Item>
		</>
	);
}

function PickDay(props: { readonly close: () => void; readonly pick: (day: string) => () => void }): ReactNode {
	const { close, pick } = props;
	const { t } = useMessages(messages);
	const tomorrow = daysAfter(useToday(), 1);
	const [day, setDay] = useState(tomorrow);

	return (
		<SheetFrame onClose={close} title={t("bringBack")}>
			<form
				className={styles["pick"]}
				onSubmit={(event) => {
					event.preventDefault();
					pick(day)();
					close();
				}}
			>
				<input
					aria-label={t("day")}
					min={tomorrow}
					onChange={(event) => {
						setDay(event.currentTarget.value);
					}}
					required
					type="date"
					value={day}
				/>
				<small>{t("untilThen")}</small>
				<span className={styles["pickActs"]}>
					<Button hierarchy="tertiary" onClick={close}>
						{t("cancel")}
					</Button>
					<Button hierarchy="primary" type="submit">
						{t("bringBack")}
					</Button>
				</span>
			</form>
		</SheetFrame>
	);
}

function StartWith({ kept, close }: { readonly kept: Kept; readonly close: () => void }): ReactNode {
	return <StartSession first={textOf(kept.parts)} onClose={close} session={kept.from?.session} />;
}
