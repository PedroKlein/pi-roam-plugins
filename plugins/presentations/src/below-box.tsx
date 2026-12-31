// What a session's decks do below its message box: one just made opens by itself, and one being presented says so.
import { Button } from "@earendil-works/elanor-react";
import { callerKeyOf, idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { useMe, useMessages, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useCallback, useState } from "react";
import { OpenOnce } from "../artifacts/web.tsx";
import { type DeckId, DeckKind } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./below-box.module.css";
import { openLarge } from "./large.tsx";

const READ = ["name", "slides", "presenting"] as const;

export function BelowBox({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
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
	const decks = useThings(session, { kind: DeckKind });

	return main.kind !== "ready" || main.main !== conversation || decks.kind !== "ready" ? null : (
		<Decks
			decks={decks.rows.map((row) => idOf(DeckKind, row)).filter((deck) => deck !== undefined)}
			session={session}
		/>
	);
}

function Decks({ session, decks }: { readonly session: SessionId; readonly decks: readonly DeckId[] }): ReactNode {
	const [before] = useState(() => new Set(decks));

	return decks.map((deck) => <Deck deck={deck} isNew={!before.has(deck)} key={deck} session={session} />);
}

function Deck({
	session,
	deck,
	isNew,
}: {
	readonly session: SessionId;
	readonly deck: DeckId;
	readonly isNew: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const me = useMe();
	const hold = useThing(DeckKind, session, deck, READ);

	const open = useCallback(() => {
		openLarge(session, deck);
	}, [session, deck]);

	if (hold.kind !== "ready") {
		return null;
	}

	const { name, slides, presenting } = hold.held.data;

	return (
		<>
			{isNew ? <OpenOnce isReady={slides.length > 0} open={open} /> : null}
			{presenting === null || me === undefined || presenting.by.key === callerKeyOf(me) ? null : (
				<output className={styles["presenting"]}>
					{t("isPresentingDeck", presenting.by.name, name)}
					<Button density="compact" hierarchy="primary" onClick={open}>
						{t("watch")}
					</Button>
				</output>
			)}
		</>
	);
}
