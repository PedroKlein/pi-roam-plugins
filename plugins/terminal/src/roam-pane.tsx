// Draws a terminal with Pi Roam's own pane, without the pane's list and status line, which this plugin has its own of.
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { useRegistry } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { TerminalsPane } from "@earendil-works/pi-roam/v1/web/terminals";
import { SessionParts } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useMemo } from "react";
import { TerminalSelection } from "./selection.tsx";
import type { SessionHere } from "./session-here.ts";
import styles from "./terminal.module.css";
import { nameOf, useWords } from "./words.ts";

/** The tab decides what shows, so the pane's own steps go nowhere. */
const stays = (): void => undefined;

interface RoamPaneProps {
	readonly here: SessionHere;
	readonly terminal: TerminalId;
	/** Once lines went to the message box. */
	readonly onSaid?: () => void;
}

export function RoamPane({ here, terminal, onSaid }: RoamPaneProps): ReactNode {
	const t = useWords();
	const main = useMainConversation(here.session);
	const found = useRegistry(SessionParts)?.find(({ part }) => part === TerminalsPane.part);
	const pane = found?.slot === "side" ? found : undefined;
	const piece = useMemo(() => pane?.pieceOf(terminal) ?? [], [pane, terminal]);
	const row = here.rows.find((each) => each.terminal === terminal);

	if (pane === undefined || main.kind !== "ready" || row === undefined) {
		return null;
	}

	const Pane = pane.component;

	return (
		<TerminalSelection name={nameOf(row, t)} onSaid={onSaid} session={here.session}>
			<div className={styles["roam"]}>
				<Pane conversation={main.main} onPiece={stays} piece={piece} session={here.session} />
			</div>
		</TerminalSelection>
	);
}
