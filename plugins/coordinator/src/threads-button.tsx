// Below a coordinator's message box: how many threads there are, whether one waits, and the way to them. They open by
// themselves once.
import { Button } from "@earendil-works/elanor-react";
import { bool, type SessionId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CallSplitIcon, plugin, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import { messages } from "../messages.ts";
import { coordinatorPlugin } from "../plugin.ts";
import styles from "./coordinator.module.css";
import { useDesk } from "./threads.ts";
import { ThreadsPane } from "./threads-pane.tsx";
import { useWaiting } from "./waiting.ts";

const Opened = plugin(coordinatorPlugin.name).pageSlot("opened", {
	initial: false,
	stored: { version: 1, schema: bool() },
});

export function ThreadsButton({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <InSession session={session} />;
}

function InSession({ session }: { readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const side = useSessionSide();
	const desk = useDesk(session);
	const waiting = useWaiting();
	const [opened, setOpened] = usePageSlot(Opened, session as WorkspaceId);
	const isDesk = desk !== undefined;

	useEffect(() => {
		if (isDesk && side !== undefined && !opened) {
			setOpened(true);
			side.open(ThreadsPane, undefined, { focus: false });
		}
	}, [isDesk, side, opened, setOpened]);

	if (desk === undefined || side === undefined) {
		return null;
	}

	const { threads } = desk.data;
	const asking = threads.filter((thread) => waiting.has(thread.session)).length;

	return (
		<Button
			aria-label={t("openThreads", asking)}
			data-open-threads=""
			hierarchy="tertiary"
			iconStart={<CallSplitIcon />}
			onClick={() => {
				side.open(ThreadsPane);
			}}
		>
			{t("threads")} <span className={styles["quiet"]}>{threads.length}</span>
			{asking === 0 ? null : <span className={styles["needsYou"]} />}
		</Button>
	);
}
