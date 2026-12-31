// The person's own desk on this page, and the sessions it tells of.
import { PI_WORKSPACE, SelectionList, type SelectionRow } from "@earendil-works/pi-roam/v1";
import { type Held, useHeld } from "@earendil-works/pi-roam/v1/web";
import { Desk, type Sent, Sessions } from "../contract.ts";

const READ = ["sent"] as const;
const LIST = ["list"] as const;
const EVERYWHERE = { screen: Sessions.name, selection: Sessions.name, workspace: PI_WORKSPACE } as const;

export interface DeskHere {
	/** The newest first. */
	readonly sent: readonly Sent[];
	readonly act: Held<typeof Desk, typeof READ>["plain"];
}

/** `undefined` until known, and for someone who isn't signed in as a person. */
export function useDesk(): DeskHere | undefined {
	const hold = useHeld(Desk, {}, READ);

	return hold.kind === "ready" ? { sent: hold.held.data.sent, act: hold.held.plain } : undefined;
}

export function useSessions(): readonly SelectionRow[] {
	const hold = useHeld(SelectionList, EVERYWHERE, LIST);

	return hold.kind === "ready" ? hold.held.data.list.rows : [];
}
