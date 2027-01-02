// The person's own desk on this page, and the sessions it tells of.
import { PI_WORKSPACE, RequestInbox, type SelectionRow } from "@earendil-works/pi-roam/v1";
import { type Held, useAction, useHeld, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { Desk, type Sent, Sessions } from "../contract.ts";

const READ = ["sent"] as const;
const REVISION = ["revision"] as const;
const EVERYWHERE = { workspace: PI_WORKSPACE } as const;
const ASKING_MAX = 100;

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

/** The sessions last used, back to those of what was `sent`: Pi gives 50 at first. */
export function useSessions(sent: readonly Sent[]): readonly SelectionRow[] {
	const list = useSelection(Sessions, EVERYWHERE);
	const rows = list.kind === "ready" ? list.rows : [];
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run } = useAction();
	const oldest = rows.at(-1)?.touchedAt ?? 0;

	const isShort =
		list.kind === "ready" &&
		list.moreAfter &&
		sent.some(({ session, at }) => at <= oldest && !rows.some(({ row }) => row === (session as string | null)));

	useEffect(() => {
		if (isShort) {
			void run(list.more);
		}
	}, [isShort, list, run]);

	return rows;
}

/** The sessions that wait for this person's answer. Roam's rows don't say it. */
export function useAsking(): ReadonlySet<string | undefined> {
	const hold = useHeld(RequestInbox, {}, REVISION);
	const inbox = hold.kind === "ready" ? hold.held : undefined;
	const revision = inbox?.data.revision;
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction(inbox);
	const [asking, setAsking] = useState<ReadonlySet<string | undefined>>(new Set());

	useEffect(() => {
		if (inbox === undefined || revision === undefined) {
			return undefined;
		}

		let current = true;

		void overlap(async (ctx) => inbox.plain.actionablePage({ limit: ASKING_MAX }, ctx)).then((read) => {
			if (current && read.kind === "done") {
				setAsking(new Set(read.value.rows.map(({ conversation }) => conversation?.session)));
			}
		});

		return () => {
			current = false;
		};
	}, [inbox, revision, overlap]);

	return asking;
}
