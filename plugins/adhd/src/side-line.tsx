// In the main chat's message box: takes what comes from a side chat, offers a side question on selected text, and
// shows the side chats in one line while their tab is closed.
import { Composer, IconButton } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ChatBubbleIcon,
	ChevronRightIcon,
	DeleteIcon,
	Menu,
	MoreHorizIcon,
	Popover,
	useAction,
	useMessages,
	usePopup,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo, useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComposerButtonProps, type SessionSide, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import type { SideChat } from "../contract.ts";
import { messages } from "../messages.ts";
import { type ChatsHere, isAnswered, isNew, useChatsHere } from "./chats-here.ts";
import { toChat, toDraft, toSide } from "./mailbox.ts";
import { SidePane, type Spot } from "./pane-spot.ts";
import { AskOnSelection } from "./selection.tsx";
import styles from "./side.module.css";

/** The part of the side chats in the main chat's message box. */
export function SideLine({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined || conversation === undefined ? null : (
		<InSession conversation={conversation} session={session} />
	);
}

function InSession({
	session,
	conversation,
}: {
	readonly session: SessionId;
	readonly conversation: string;
}): ReactNode {
	const main = useMainConversation(session);
	const side = useSessionSide();
	const here = useChatsHere(session);

	return main.kind === "ready" && main.main === conversation && side !== undefined && here !== undefined ? (
		<Line here={here} session={session} side={side} />
	) : null;
}

interface LineProps {
	readonly session: SessionId;
	readonly side: SessionSide;
	readonly here: ChatsHere;
}

function Line({ session, side, here }: LineProps): ReactNode {
	const { t } = useMessages(messages);
	const actions = Composer.useActions();
	const [at, setAt] = useState<HTMLSpanElement | null>(null);
	const list = usePopup();
	const shown = useSyncExternalStore(toSide.subscribe, () => toSide.isTaken(session));
	const { chats } = here;
	const [newest] = chats;
	const unseen = chats.find(isNew);

	useEffect(
		() =>
			toChat.take(session, ({ id, markdown }) => {
				const text = markdown.trim();
				const chip = { kind: "quote", id: `quote:${id}`, label: text.replace(/\s+/g, " ").slice(0, 80), text };
				actions.insert([`${t("fromSideChat")} `, chip, "\n"], { at: "end" });
				actions.focus({ at: "end" });
			}),
		[session, actions, t],
	);

	useEffect(
		() =>
			toDraft.take(session, (text) => {
				actions.insert(text, { at: "end" });
				actions.focus({ at: "end" });
			}),
		[session, actions],
	);

	const open = (spot: Spot) => {
		list.onOpenChange(false);
		side.open(SidePane, spot);
	};

	return (
		<>
			<span hidden ref={setAt} />
			<AskOnSelection
				from={at}
				onAsk={(passage) => {
					toSide.give(session, { passage });
					side.open(SidePane);
				}}
			/>
			{newest === undefined || (shown && chats.length === 1) ? null : (
				<div className={styles["line"]} data-side-line={unseen === undefined ? "" : "new"}>
					{chats.length === 1 ? (
						<button
							aria-label={t("openSideChat")}
							className={styles["lineOpen"]}
							onClick={() => {
								open(newest.conversation);
							}}
							type="button"
						>
							<Mark isNew={unseen !== undefined} />
							<b>{t("sideChat")}</b>
							<span className={styles["cut"]}>{newest.question}</span>
							<ChevronRightIcon className={styles["mark"]} />
						</button>
					) : (
						<Popover.Root popup={list}>
							<Popover.Trigger render={<button className={styles["lineOpen"]} type="button" />}>
								<Mark isNew={unseen !== undefined} />
								<b>{t("sideChats", chats.length)}</b>
								<span className={styles["cut"]}>{unseen?.question}</span>
								<ChevronRightIcon className={styles["mark"]} />
							</Popover.Trigger>
							<Popover.Portal>
								<Popover.Positioner align="start" side="top" sideOffset={6}>
									<Popover.Popup className={styles["list"]} data-side-list="">
										<div className={styles["rows"]}>
											{chats.map((chat) => (
												<Row chat={chat} here={here} key={chat.conversation} onOpen={open} />
											))}
										</div>
										<button
											className={styles["new"]}
											onClick={() => {
												open("new");
											}}
											type="button"
										>
											<AddIcon />
											{t("newSideChat")}
										</button>
									</Popover.Popup>
								</Popover.Positioner>
							</Popover.Portal>
						</Popover.Root>
					)}
				</div>
			)}
		</>
	);
}

function Mark({ isNew: fresh }: { readonly isNew: boolean }): ReactNode {
	return fresh ? <span className={styles["dot"]} data-side-new="" /> : <ChatBubbleIcon className={styles["mark"]} />;
}

function Row(props: {
	readonly chat: SideChat;
	readonly here: ChatsHere;
	readonly onOpen: (spot: Spot) => void;
}): ReactNode {
	const { chat, here, onOpen } = props;
	const { t } = useMessages(messages);
	const menu = usePopup();
	const removing = useAction();
	const { conversation } = chat;
	const answeredAt = isAnswered(chat) ? chat.answeredAt : undefined;

	return (
		<div className={styles["row"]} data-side-row={conversation}>
			<button
				className={styles["rowOpen"]}
				onClick={() => {
					onOpen(conversation);
				}}
				type="button"
			>
				<Mark isNew={isNew(chat)} />
				<span className={styles["said"]}>
					<span className={styles["cut"]}>{chat.question}</span>
					<span className={styles["quiet"]}>
						{chat.startWith === "nothing" ? `${t("startedBlank")} · ` : ""}
						{t(answeredAt === undefined ? "asked" : "answered")} <TimeAgo at={answeredAt ?? chat.askedAt} />
					</span>
				</span>
			</button>
			<Menu.Root popup={menu}>
				<Menu.Trigger
					render={
						<IconButton
							aria-label={t("more", chat.question)}
							density="compact"
							hierarchy="tertiary"
							disabled={removing.pending}
						>
							<MoreHorizIcon />
						</IconButton>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup>
							<Menu.Item
								icon={<DeleteIcon />}
								onClick={() =>
									void removing.run(async (context) => here.send.forget({ conversation }, context))
								}
							>
								{t("remove")}
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
		</div>
	);
}
