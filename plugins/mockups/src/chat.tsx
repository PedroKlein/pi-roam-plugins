// The session's own conversation beside the canvas: the same transcript and message box as in the session.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { AgentConversation, SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	AttachDrop,
	SessionComposer,
	type SessionComposerHandle,
	Transcript,
	TranscriptDock,
	useMarkRead,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useRef } from "react";
import styles from "./large.module.css";

const NOTHING = [] as const;

export function Chat({
	session,
	title,
	children,
}: {
	readonly session: SessionId;
	readonly title: string;
	/** The way out, at the head's end. */
	readonly children: ReactNode;
}): ReactNode {
	const composer = useRef<SessionComposerHandle>(null);
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const feed = useHeld(AgentConversation, conversation && { session, conversation }, NOTHING);
	const { onShown } = useMarkRead(session);
	useHeld(SessionPresence, { session }, NOTHING);
	const canSend = feed.kind === "ready" && feed.held.can.send !== undefined;

	const sends = canSend
		? {
				onQuote: (quote: Parameters<SessionComposerHandle["quote"]>[0]) => composer.current?.quote(quote),
				onPickModel: () => composer.current?.pickModel(),
			}
		: undefined;

	return (
		<section aria-label={title} className={styles["chat"]} data-chat="">
			<header className={styles["chatHead"]}>
				<strong>{title}</strong>
				{children}
			</header>
			<AttachDrop to={composer}>
				<div className={styles["talk"]}>
					<Transcript conversation={conversation} onShown={onShown} session={session} {...sends} />
					<TranscriptDock>
						{canSend && conversation !== undefined ? (
							<SessionComposer conversation={conversation} key={conversation} ref={composer} session={session} />
						) : null}
					</TranscriptDock>
				</div>
			</AttachDrop>
		</section>
	);
}
