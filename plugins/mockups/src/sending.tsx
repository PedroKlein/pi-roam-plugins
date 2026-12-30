// Sending comments to Pi together: one message that names them all.
import { type SessionId, sessionOf, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import { CommentsMention, type MockupId } from "../contract.ts";
import { messages } from "../messages.ts";

const INFO = ["info"] as const;
const NOTHING = [] as const;

export interface Send {
	/** Whether the comments are on their way. */
	readonly send: (comments: readonly string[], words?: string) => Promise<boolean>;
	readonly isPending: boolean;
	readonly error: string | undefined;
}

interface Place {
	readonly name: string;
	/** Only where the mockup is a session's. */
	readonly session?: SessionId;
	/** Only for people who may write to the session's agent. */
	readonly pi?: Send | undefined;
}

/** Draws with what is known of the place a mockup is in, once it is. */
export function InPlace({
	workspace,
	mockup,
	children,
}: {
	readonly workspace: WorkspaceId;
	readonly mockup: MockupId;
	readonly children: (place: Place) => ReactNode;
}): ReactNode {
	const place = useWorkspace(workspace, INFO);

	if (place.kind !== "ready") {
		return null;
	}

	const { kind, name } = place.held.data.info;

	return kind === SessionWorkspace.name ? (
		<InSession mockup={mockup} session={sessionOf(workspace)}>
			{(pi): ReactNode => children({ name, session: sessionOf(workspace), pi })}
		</InSession>
	) : (
		children({ name })
	);
}

function InSession({
	session,
	mockup,
	children,
}: {
	readonly session: SessionId;
	readonly mockup: MockupId;
	readonly children: (pi: Send | undefined) => ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction();
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const feed = useHeld(AgentConversation, conversation && { session, conversation }, NOTHING);
	const to = feed.kind === "ready" ? feed.held.can.send : undefined;

	return children(
		to && {
			isPending: action.pending,
			error: action.error,
			send: async (comments, words = "") => {
				const label = t("someComments", comments.length);

				const mention = mentionPart(
					CommentsMention,
					{ workspace: session, mockup, comments: [...comments] },
					label,
				);

				const parts = words.trim() === "" ? [mention] : [mention, ` ${words.trim()}`];

				const { kind } = await action.run(async (context) =>
					to.submit({ parts, whenBusy: "steer", requestId: uuidv7() }, context),
				);

				return kind === "done";
			},
		},
	);
}
