import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { RowNote, useHeld, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useConversationLocation } from "@earendil-works/pi-roam/v1/web/sessions";
import type { SharePartProps } from "@earendil-works/pi-roam/v1/web/things";
import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { AgentsDevice } from "../contract.ts";
import { messages } from "../messages.ts";

const INFO = ["info"] as const;
const RISK_READ = ["atRisk"] as const;
const LOST_READ = ["device", "lost"] as const;

/** Under the message box of a session that works on This device while its agents are kept off it. */
export function DeviceLost({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <SessionNote lost session={session} text="deviceLost" />;
}

/** Atop Share, while giving someone a role there can still take This device from agents. */
export function DeviceAtRisk({ workspace, thing }: SharePartProps): ReactNode {
	return thing === undefined ? <PlaceAtRisk workspace={workspace} /> : null;
}

function PlaceAtRisk({ workspace }: { readonly workspace: WorkspaceId }): ReactNode {
	const place = useWorkspace(workspace, INFO);
	const held = useHeld(AgentsDevice, { workspace }, RISK_READ);
	const kind = place.kind === "ready" ? place.held.data.info.kind : undefined;
	const atRisk = held.kind === "ready" && held.held.data.atRisk;

	if (kind === undefined || !atRisk) {
		return null;
	}

	return kind === SessionWorkspace.name ? (
		<SessionNote lost={false} session={workspace as string as SessionId} text="deviceAtRisk" />
	) : (
		<Note text="deviceAtRisk" />
	);
}

interface NoteProps {
	readonly text: "deviceAtRisk" | "deviceLost";
}

interface SessionNoteProps extends NoteProps {
	readonly session: SessionId;
	readonly lost: boolean;
}

/** Nothing in a session that works on another machine, such as a sandbox: its agents are off This device on purpose. */
function SessionNote({ session, lost, text }: SessionNoteProps): ReactNode {
	const held = useHeld(AgentsDevice, { workspace: session as string as WorkspaceId }, LOST_READ);
	const works = useConversationLocation(session, undefined);
	const data = held.kind === "ready" ? held.held.data : undefined;
	const machine = works.kind === "ready" ? works.chosen?.machine : undefined;

	return data !== undefined && machine === data.device && data.lost === lost ? <Note text={text} /> : null;
}

function Note({ text }: NoteProps): ReactNode {
	const { t } = useMessages(messages);

	return <RowNote>{t(text)}</RowNote>;
}
