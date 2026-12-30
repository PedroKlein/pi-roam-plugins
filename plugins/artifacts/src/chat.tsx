// The session's own conversation beside an artifact: the same transcript and message box as in the session.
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
import { createContext, type ReactNode, useRef, useState } from "react";
import styles from "./large.module.css";

const NOTHING = [] as const;

/** Where the comments that aren't sent are told of in this chat: over its message box. */
export const AboveBox = createContext<HTMLElement | null>(null);

export function Chat({ session, title }: { readonly session: SessionId; readonly title: string }): ReactNode {
	const composer = useRef<SessionComposerHandle>(null);
	const [above, setAbove] = useState<HTMLElement | null>(null);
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
			<AttachDrop to={composer}>
				<div className={styles["talk"]}>
					<Transcript conversation={conversation} onShown={onShown} session={session} {...sends} />
					<TranscriptDock>
						<div ref={setAbove} />
						{canSend && conversation !== undefined ? (
							<AboveBox value={above}>
								<SessionComposer
									conversation={conversation}
									key={conversation}
									ref={composer}
									session={session}
								/>
							</AboveBox>
						) : null}
					</TranscriptDock>
				</div>
			</AttachDrop>
		</section>
	);
}
