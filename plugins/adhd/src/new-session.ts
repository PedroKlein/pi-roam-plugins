import { type Context, type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";

const NOTHING = [] as const;

/** Makes a session in `place`. */
export function useNewSession(place: WorkspaceId | undefined): (context: Context) => Promise<SessionId> {
	const { t } = useMessages(messages);
	const target = useWorkspace(place, NOTHING);
	const make = target.kind === "ready" ? target.held.can.make : undefined;

	return async (context) => {
		if (make === undefined) {
			throw new Error(t("cantStart"));
		}

		const args = { kind: SessionWorkspace.name, name: t("sessionName"), input: { nameFromFirstMessage: true } };

		return sessionOf((await make.makeWorkspace(args, context)).workspace);
	};
}
