// The line under the message box of a session that opened a pull request: how it stands, and what to do about it.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { PullIcon } from "./icons.tsx";
import { Next, useStanding } from "./parts.tsx";
import { PullPane } from "./pull-pane.tsx";
import styles from "./pulls.module.css";
import { usePullsOf } from "./pulls-here.ts";
import { needsYou } from "./standing.ts";

export function SessionLine({ where: { session, conversation } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <InSession conversation={conversation} session={session} />;
}

function InSession(props: { readonly session: SessionId; readonly conversation: string | undefined }): ReactNode {
	const { t } = useMessages(messages);
	const words = useStanding();
	const main = useMainConversation(props.session);
	const side = useSessionSide();
	const own = usePullsOf(props.session);
	const [pull] = own?.pulls ?? [];

	if (own === undefined || pull === undefined || main.kind !== "ready" || main.main !== props.conversation) {
		return null;
	}

	return (
		<div className={styles["line"]} data-pull-line="" data-you={needsYou(pull)}>
			<button
				aria-label={t("openPane", pull.number)}
				onClick={() => {
					side?.open(PullPane);
				}}
				type="button"
			>
				<PullIcon />
				{t("line", pull.number, words(pull))}
			</button>
			<Next act={own.here.act} pull={pull} />
		</div>
	);
}
