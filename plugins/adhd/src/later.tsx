// Messages for later in the main chat: the button beside Send that keeps one, and those kept, drawn above the message
// box as the person's next messages.
import { Button, Composer, IconButton } from "@earendil-works/elanor-react";
import { bool, int, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	ErrorLine,
	ExpandLessIcon,
	ExpandMoreIcon,
	HistoryIcon,
	plugin,
	useAction,
	useMessages,
	usePageSlot,
} from "@earendil-works/pi-roam/v1/web";
import { useMainConversation, useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, type RefCallback, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import { GoalAbove } from "./focus-side.tsx";
import { Meanwhile } from "./meanwhile.tsx";
import { Count, NoteMenu, Sticky, useSendNote } from "./note-acts.tsx";
import styles from "./notes.module.css";
import { type NotesHere, useNotesHere } from "./notes-here.ts";
import { NotesPane } from "./pane-spot.ts";
import { allOf, textOf, toParts, toWritten, type Written } from "./parts.ts";
import { type Told, useMissed, WhereWasI } from "./where.tsx";

const adhdWeb = plugin(adhdPlugin.name);
const Minimized = adhdWeb.pageSlot("minimized", { initial: false, stored: { version: 1, schema: bool() } });
/** The end of the run after which the person said "Not yet". */
const PutOff = adhdWeb.pageSlot("put-off", { initial: 0, stored: { version: 1, schema: int() } });

const SHOWN = 2;
const RUNS = ["conversations"] as const;

interface MainChat {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
	readonly here: NotesHere;
}

/** The main chat a composer part is in, with the person's notes; `undefined` in every other composer. */
function useMainChat({ session, conversation }: { session: SessionId; conversation: ConversationKey }) {
	const main = useMainConversation(session);
	const here = useNotesHere(session);

	return main.kind === "ready" && main.main === conversation && here !== undefined
		? { session, conversation, here }
		: undefined;
}

/** Beside Send: keeps what is written for later. */
export function LaterButton({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<Keep conversation={conversation} session={session} />
	);
}

function Keep(where: { readonly session: SessionId; readonly conversation: ConversationKey }): ReactNode {
	const { t } = useMessages(messages);
	const chat = useMainChat(where);
	const actions = Composer.useActions();
	const nothing = Composer.useValue((value: Written) => toParts(value) === undefined);
	const keeping = useAction();

	const keep = async () => {
		const value = actions.getValue() as Written;
		const parts = toParts(value);

		if (parts === undefined) {
			return;
		}

		const done = await keeping.run(async (context) => chat?.here.keep("message", parts, context));

		if (done.kind === "done") {
			actions.insert("", { at: allOf(value) });
			actions.focus({ at: "end" });
		}
	};

	return chat === undefined ? null : (
		<Button
			className={styles["later"]}
			data-later=""
			density="compact"
			disabled={nothing}
			hierarchy="tertiary"
			iconStart={<HistoryIcon />}
			onClick={() => void keep()}
			pending={keeping.pending}
			title={keeping.error ?? t("laterHint")}
		>
			{t("later")}
		</Button>
	);
}

/** Above the message box: what the person kept in this session. */
export function LaterStrip({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<InMain conversation={conversation} session={session} />
	);
}

function InMain(where: { readonly session: SessionId; readonly conversation: ConversationKey }): ReactNode {
	const chat = useMainChat(where);
	const { top, ref } = useTopOfDock();
	const run = useMainRun(where.session, where.conversation);

	const told = useMissed(
		where.session,
		chat === undefined ? undefined : run?.lastActivityAt,
		run?.run.kind === "busy",
	);

	return (
		<>
			<span hidden ref={ref} />
			{chat === undefined ? null : <GoalAbove />}
			{chat === undefined || top === undefined
				? null
				: createPortal(
						<>
							{told === undefined ? <Strip {...chat} /> : <Missed {...chat} told={told} />}
							<Meanwhile isRunning={run?.run.kind === "busy"} session={where.session} />
						</>,
						top,
					)}
		</>
	);
}

/** An element of our own above everything in the dock around `ref`'s element: Pi has no place for a part there. */
function useTopOfDock(): { readonly top: Element | undefined; readonly ref: RefCallback<Element> } {
	const [top, setTop] = useState<Element>();

	const ref = useCallback((at: Element | null) => {
		const dock = at?.closest("[data-main-foot]");

		if (dock === null || dock === undefined) {
			return undefined;
		}

		const made = document.createElement("div");
		made.className = styles["top"] ?? "";
		dock.prepend(made);
		setTop(made);

		return () => {
			made.remove();
			setTop(undefined);
		};
	}, []);

	return { top, ref };
}

/** Where was I? in place of the notes, with the first message for later one press away. */
function Missed({ here, told }: MainChat & { readonly told: Told }): ReactNode {
	const actions = Composer.useActions();
	const taking = useAction();
	const [next] = here.later;

	return (
		<WhereWasI
			next={
				next === undefined
					? undefined
					: {
							text: textOf(next.parts),
							take: () =>
								void taking.run(async (context) => {
									await here.send.remove({ id: next.id }, context);
									actions.insert(toWritten(next.parts), { at: "end", startLine: true });
									actions.focus({ at: "end" });
								}),
						}
			}
			told={told}
		/>
	);
}

function Strip({ session, conversation, here }: MainChat): ReactNode {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const actions = Composer.useActions();
	const [minimized, setMinimized] = usePageSlot(Minimized, session);
	const [putOff, setPutOff] = usePageSlot(PutOff, session);
	const sending = useSendNote(session, conversation, here);
	const editing = useAction();
	const { later, mine } = here;
	const [next] = later;
	const endedAt = useEndOfRun(session, conversation);
	const isUp = next !== undefined && endedAt !== undefined && next.keptAt < endedAt && putOff < endedAt;
	const count = later.length + mine.length;

	if (count === 0) {
		return null;
	}

	if (minimized) {
		const first = next ?? mine[0];
		const many = t("howMany", later.length, mine.length);

		return (
			<button
				className={styles["line"]}
				data-later-line={isUp ? "up" : ""}
				onClick={() => {
					setMinimized(false);
				}}
				type="button"
			>
				<HistoryIcon />
				<b>{t(isUp ? "piIsDoneShort" : "later")}</b>
				<span className={styles["cut"]}>{first === undefined ? "" : textOf(first.parts)}</span>
				<span aria-label={many} className={styles["counts"]} role="img" title={many}>
					<Count of="message">{later.length}</Count>
					<Count of="note">{mine.length}</Count>
				</span>
				<ExpandLessIcon />
			</button>
		);
	}

	return (
		<section aria-label={t("later")} className={styles["strip"]} data-later-strip="">
			<header className={styles["head"]}>
				<span>{t("later")}</span>
				<Button data-later-all="" density="compact" hierarchy="tertiary" onClick={() => side?.open(NotesPane)}>
					{t("all", count)}
				</Button>
				<IconButton
					aria-label={t("minimize")}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setMinimized(true);
					}}
				>
					<ExpandMoreIcon />
				</IconButton>
			</header>
			<ErrorLine text={sending.error ?? editing.error} />
			<div className={styles["kept"]}>
				{mine.slice(-1).map((note) => (
					<Sticky here={here} key={note.id} note={note} session={session} small />
				))}
				<div className={styles["next"]}>
					{later.slice(0, SHOWN).map((note, index) =>
						index > 0 ? (
							<p className={styles["behind"]} data-note="message" key={note.id}>
								{textOf(note.parts)}
							</p>
						) : (
							<div className={styles["ghost"]} data-first={isUp ? "up" : ""} data-note="message" key={note.id}>
								{isUp ? <b>{t("piIsDone")}</b> : null}
								<p>{textOf(note.parts)}</p>
								<span className={styles["acts"]}>
									<Button
										data-later-send=""
										density="compact"
										hierarchy={isUp ? "primary" : "tertiary"}
										onClick={() => {
											sending.run(note);
										}}
										pending={sending.pending}
									>
										{t("send")}
									</Button>
									{isUp ? (
										<Button
											density="compact"
											hierarchy="tertiary"
											onClick={() => {
												setPutOff(endedAt);
											}}
										>
											{t("notYet")}
										</Button>
									) : null}
									<Button
										density="compact"
										hierarchy="tertiary"
										onClick={() =>
											void editing.run(async (context) => {
												await here.send.remove({ id: note.id }, context);
												actions.insert(toWritten(note.parts), { at: "end", startLine: true });
												actions.focus({ at: "end" });
											})
										}
										pending={editing.pending}
									>
										{t("edit")}
									</Button>
									<NoteMenu here={here} note={note} session={session} />
								</span>
							</div>
						),
					)}
					{later.length > SHOWN ? <span className={styles["behind"]} /> : null}
				</div>
			</div>
		</section>
	);
}

/** When the main chat's last run ended by itself; `undefined` while one runs and after one that stopped or failed. */
function useEndOfRun(session: SessionId, conversation: ConversationKey): number | undefined {
	const own = useMainRun(session, conversation);

	return own?.run.kind === "idle" ? own.lastActivityAt : undefined;
}

function useMainRun(session: SessionId, conversation: ConversationKey) {
	const agent = useSessionAgent(session, RUNS);

	return agent.kind === "ready"
		? agent.held.data.conversations.rows.find((each) => each.conversation === conversation)
		: undefined;
}
