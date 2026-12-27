// Opens a page in the session's Browser, where a person can sign in, with that person in control of it.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useAction, useHeld, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { PageOpener } from "./browser.ts";
import { BrowserPart } from "./panes.ts";

/** Whether the Browser plugin is here. */
export function useHasBrowser(): boolean {
	return useRegistry(SessionParts)?.some(({ part }) => part === BrowserPart.part) === true;
}

export interface OpenPage {
	readonly ready: boolean;
	readonly pending: boolean;
	readonly error: string | undefined;
	/** Answers whether it opened. */
	readonly open: (url: string) => Promise<boolean>;
}

/** Only where `useHasBrowser` holds, and inside a session's area. */
export function useOpenPage(session: SessionId, conversation: ConversationKey): OpenPage {
	const side = useSessionSide();
	const hold = useHeld(PageOpener, { session, conversation }, []);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);

	return {
		ready: held !== undefined && side !== undefined,
		pending: action.pending,
		error: hold.kind === "failed" ? hold.error : action.error,
		open: async (url) => {
			side?.open(BrowserPart, conversation);

			return (await action.run(async (ctx) => held?.plain.open({ url }, ctx))).kind === "done";
		},
	};
}
