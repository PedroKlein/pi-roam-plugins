// What stands beside the canvas: the session's chat, or every comment. The chat stays as it was meanwhile.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { Chat } from "./chat.tsx";
import { CommentList, openCount } from "./comment-list.tsx";
import styles from "./large.module.css";

export function Side({
	session,
	title,
	children,
	...list
}: ComponentProps<typeof CommentList> & {
	readonly session: SessionId;
	readonly title: string;
	/** The way out, at the head's end. */
	readonly children: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const [isListing, setListing] = useState(false);

	const tab = (name: string, isHere: boolean, onPress: () => void, count?: number): ReactNode => (
		<button aria-selected={isHere} onClick={onPress} role="tab" type="button">
			{name}
			{count === undefined ? null : <small>{String(count)}</small>}
		</button>
	);

	return (
		<div className={styles["beside"]}>
			<header className={styles["sideHead"]}>
				<div className={styles["sideTabs"]} role="tablist">
					{tab(t("chat"), !isListing, () => {
						setListing(false);
					})}
					{tab(
						t("commentsTab"),
						isListing,
						() => {
							setListing(true);
						},
						openCount(list.held.data.comments) || undefined,
					)}
				</div>
				{children}
			</header>
			<div className={styles["sidePanel"]} hidden={isListing}>
				<Chat session={session} title={title} />
			</div>
			{isListing ? <CommentList {...list} /> : null}
		</div>
	);
}
