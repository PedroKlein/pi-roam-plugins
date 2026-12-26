// What can be done with a note, wherever it shows.
import { IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddIcon,
	DeleteIcon,
	KeepIcon,
	Menu,
	MoreHorizIcon,
	ReplyIcon,
	TaskAltIcon,
	useAction,
	useHeld,
	useMessages,
	usePopup,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import type { Note } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./notes.module.css";
import type { NotesHere } from "./notes-here.ts";
import { textOf } from "./parts.ts";
import { StartSession } from "./start-session.tsx";
import { useTodos } from "./todos-here.ts";

const NOTHING = [] as const;
const INFO = ["info"] as const;

/** Sends a note to the main chat, where a working agent takes it once its run ends, and forgets the note. */
export function useSendNote(
	session: SessionId,
	main: ConversationKey,
	{ send }: NotesHere,
): {
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly run: (note: Note) => void;
} {
	const chat = useHeld(AgentConversation, { session, conversation: main }, NOTHING);
	const sender = chat.kind === "ready" ? chat.held.can.send : undefined;
	const sending = useAction();

	return {
		pending: sending.pending || sender === undefined,
		error: sending.error,
		run: ({ id, parts }) => {
			if (sender !== undefined) {
				void sending.run(async (context) => {
					await sender.submit({ parts: [...parts], whenBusy: "followUp", requestId: id }, context);
					await send.remove({ id }, context);
				});
			}
		},
	};
}

/** The ⋯ menu of a note. */
export function NoteMenu(props: {
	readonly note: Note;
	readonly session: SessionId;
	readonly here: NotesHere;
}): ReactNode {
	const { note, session, here } = props;
	const { id, whom } = note;
	const { t } = useMessages(messages);
	const menu = usePopup();
	const sheet = useSheet();
	const acting = useAction();
	const text = textOf(note.parts);
	const todos = useTodos();
	const own = useWorkspace(session, INFO);
	const name = own.kind === "ready" ? own.held.data.info.name : undefined;

	const remove = () => void acting.run(async (context) => here.send.remove({ id }, context));

	return (
		<>
			<Menu.Root popup={menu}>
				<Menu.Trigger
					render={
						<IconButton
							aria-label={t("more", text.slice(0, 80))}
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
						<Menu.Popup>
							<Menu.Item
								icon={<AddIcon />}
								onClick={() => {
									sheet.open("start");
								}}
							>
								{t("startWithIt")}
							</Menu.Item>
							<Menu.Item
								icon={whom === "pi" ? <KeepIcon /> : <ReplyIcon />}
								onClick={() =>
									void acting.run(async (context) =>
										here.send.turn({ id, whom: whom === "pi" ? "me" : "pi" }, context),
									)
								}
							>
								{t(whom === "pi" ? "toMe" : "toPi")}
							</Menu.Item>
							{todos === undefined || name === undefined ? null : (
								<Menu.Item
									icon={<TaskAltIcon />}
									onClick={() =>
										void acting.run(async (context) => {
											await todos.send.add({ id, text, from: { session, name } }, context);
											await here.send.remove({ id }, context);
										})
									}
								>
									{t("toTodo")}
								</Menu.Item>
							)}
							<Menu.Item icon={<DeleteIcon />} onClick={remove}>
								{t("remove")}
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{sheet.isOpen("start") ? (
				<StartSession
					first={text}
					onClose={() => {
						sheet.close();
					}}
					onStarted={remove}
					session={session}
				/>
			) : null}
		</>
	);
}

/** How many messages or notes there are, in the look of what it counts. */
export function Count({ of, children }: { readonly of: Note["whom"]; readonly children: number }): ReactNode {
	return children === 0 ? null : (
		<span className={styles["count"]} data-of={of}>
			{children}
		</span>
	);
}

/** A note to oneself, as a sticky note. */
export function Sticky({
	note,
	session,
	here,
	small = false,
}: {
	readonly note: Note;
	readonly session: SessionId;
	readonly here: NotesHere;
	readonly small?: boolean;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div
			className={`${styles["paper"] ?? ""} ${styles["sticky"] ?? ""}`}
			data-note="me"
			data-small={small ? "" : undefined}
		>
			<p>{textOf(note.parts)}</p>
			<span className={styles["stickyFoot"]}>
				{small ? t("forMe") : <TimeAgo at={note.keptAt} />}
				<NoteMenu here={here} note={note} session={session} />
			</span>
		</div>
	);
}
