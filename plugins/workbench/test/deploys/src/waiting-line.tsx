import { idOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { useMessages, useThing, useThings } from "@earendil-works/pi-roam/v1/web";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { type BoardId, BoardKind } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./deploys.module.css";

export function WaitingLine({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <InSession session={session} />;
}

function InSession({ session }: { readonly session: SessionId }): ReactNode {
	const listed = useThings(session, { kind: BoardKind });
	const row = listed.kind === "ready" ? listed.rows.at(-1) : undefined;
	const board = row === undefined ? undefined : idOf(BoardKind, row);

	return board === undefined ? null : <Line board={board} session={session} />;
}

function Line({ session, board }: { readonly session: SessionId; readonly board: BoardId }): ReactNode {
	const { t } = useMessages(messages);
	const hold = useThing(BoardKind, session, board, ["deploys"]);

	const waiting =
		hold.kind === "ready" ? hold.held.data.deploys.find((each) => each.waitsFor !== undefined) : undefined;

	return waiting === undefined ? null : (
		<span className={styles["line"]} data-deploys-line="">
			{t("waiting", waiting.app, waiting.waitsFor ?? "")}
		</span>
	);
}
