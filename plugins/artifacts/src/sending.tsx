// Sending comments to Pi together: one message that names them all.
import { type SessionId, sessionOf, type ThingId, uuidv7, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { mentionPart } from "@earendil-works/pi-roam/v1/mentions";
import { AgentConversation, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { CommentsMention } from "../share/contract.ts";
import type { Send } from "../share/web.tsx";

const INFO = ["info"] as const;
const NOTHING = [] as const;

export interface PlaceOfArtifact {
	readonly name: string;
	/** Only where the artifact is a session's. */
	readonly session?: SessionId;
	/** Only for people who may write to the session's agent. */
	readonly pi?: Send | undefined;
}

/** Draws with what is known of the place an artifact is in, once it is. */
export function InPlace({
	workspace,
	artifact,
	kind,
	children,
}: {
	readonly workspace: WorkspaceId;
	readonly artifact: ThingId;
	readonly kind: string;
	readonly children: (place: PlaceOfArtifact) => ReactNode;
}): ReactNode {
	const place = useWorkspace(workspace, INFO);

	if (place.kind !== "ready") {
		return null;
	}

	const { kind: placeKind, name } = place.held.data.info;

	return placeKind === SessionWorkspace.name ? (
		<InSession artifact={artifact} kind={kind} session={sessionOf(workspace)}>
			{(pi): ReactNode => children({ name, session: sessionOf(workspace), pi })}
		</InSession>
	) : (
		children({ name })
	);
}

function InSession({
	session,
	artifact,
	kind,
	children,
}: {
	readonly session: SessionId;
	readonly artifact: ThingId;
	readonly kind: string;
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
					{ workspace: session, artifact, kind, comments: [...comments] },
					label,
				);

				const parts = words.trim() === "" ? [mention] : [mention, ` ${words.trim()}`];

				const sent = await action.run(async (context) =>
					to.submit({ parts, whenBusy: "steer", requestId: uuidv7() }, context),
				);

				return sent.kind === "done";
			},
		},
	);
}
