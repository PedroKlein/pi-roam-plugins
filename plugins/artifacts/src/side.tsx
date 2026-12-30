// What stands beside an artifact: the session's chat, every comment, and what its kind adds. The chat stays as it was
// meanwhile.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import type { Aside } from "../share/web.tsx";
import { Chat } from "./chat.tsx";
import { CommentList, openCount } from "./comment-list.tsx";
import styles from "./large.module.css";
import { useRoom } from "./room.tsx";

const CHAT = "chat";
const COMMENTS = "comments";

export function Side({
	session,
	asides,
	onOpen,
	children,
}: {
	readonly session: SessionId;
	readonly asides: readonly Aside[];
	readonly onOpen: (comment: string) => void;
	/** The way out, at the head's end. */
	readonly children: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const { comments, place } = useRoom();
	const [shown, setShown] = useState(CHAT);

	const tabs = [
		{ id: CHAT, title: t("chat"), count: 0 },
		{ id: COMMENTS, title: t("commentsTab"), count: openCount(comments) },
		...asides.map(({ id, title }) => ({ id, title, count: 0 })),
	];

	return (
		<div className={styles["beside"]}>
			<header className={styles["sideHead"]}>
				<div className={styles["sideTabs"]} role="tablist">
					{tabs.map((tab) => (
						<button
							aria-selected={tab.id === shown}
							key={tab.id}
							onClick={() => {
								setShown(tab.id);
							}}
							role="tab"
							type="button"
						>
							{tab.title}
							{tab.count > 0 ? <small>{String(tab.count)}</small> : null}
						</button>
					))}
				</div>
				{children}
			</header>
			<div className={styles["sidePanel"]} hidden={shown !== CHAT}>
				<Chat session={session} title={place} />
			</div>
			{shown === COMMENTS ? <CommentList onOpen={onOpen} /> : null}
			{asides.find(({ id }) => id === shown)?.content}
		</div>
	);
}
