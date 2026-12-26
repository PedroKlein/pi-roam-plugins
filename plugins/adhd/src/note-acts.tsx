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
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import type { Drawer, Kept } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./notes.module.css";
import type { NotesHere } from "./notes-here.ts";
import { textOf } from "./parts.ts";
import { StartSession } from "./start-session.tsx";

const NOTHING = [] as const;

/** Sends a note to the main chat, where a working agent takes it once its run ends, and forgets the note. */
export function useSendNote(
	session: SessionId,
	main: ConversationKey,
	{ send }: NotesHere,
): {
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly run: (note: Kept) => void;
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
	readonly note: Kept;
	readonly session: SessionId;
	readonly here: NotesHere;
}): ReactNode {
	const { note, session, here } = props;
	const { id, drawer } = note;
	const { t } = useMessages(messages);
	const menu = usePopup();
	const sheet = useSheet();
	const acting = useAction();
	const text = textOf(note.parts);

	const move = (to: Drawer) => () =>
		void acting.run(async (context) => here.send.move({ id, drawer: to, day: null }, context));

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
								icon={drawer === "message" ? <KeepIcon /> : <ReplyIcon />}
								onClick={move(drawer === "message" ? "note" : "message")}
							>
								{t(drawer === "message" ? "toMe" : "toPi")}
							</Menu.Item>
							<Menu.Item icon={<TaskAltIcon />} onClick={move("todo")}>
								{t("toTodo")}
							</Menu.Item>
							<Menu.Item icon={<KeepIcon />} onClick={move("remember")}>
								{t("toRemember")}
							</Menu.Item>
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
export function Count({ of, children }: { readonly of: "message" | "note"; readonly children: number }): ReactNode {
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
	readonly note: Kept;
	readonly session: SessionId;
	readonly here: NotesHere;
	readonly small?: boolean;
}): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div
			className={`${styles["paper"] ?? ""} ${styles["sticky"] ?? ""}`}
			data-note="note"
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
