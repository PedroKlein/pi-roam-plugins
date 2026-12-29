// What a pet knows of Pi: the person's pets, what waits for them, which sessions work and what just ended, and where
// everything is.
import {
	PI_WORKSPACE,
	Pi,
	RequestInbox,
	type RequestView,
	RolePlaces,
	SelectionList,
	type SelectionRow,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type Held, useAction, useHeld, useMe } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Mine, type Owned, Sessions } from "../contract.ts";
import { type Ended, Runs } from "./runs.ts";
import { FIRST } from "./starters.ts";

const PETS = ["pets", "isNew"] as const;
const AWAY = ["away"] as const;
const LIST = ["list"] as const;
const REVISION = ["revision"] as const;
const ASKED_MAX = 20;
const EVERYWHERE = { screen: Sessions.name, selection: Sessions.name, workspace: PI_WORKSPACE } as const;
const PLACES = { under: PI_WORKSPACE, kind: "", containers: true, makes: "", activity: false } as const;

/** The pet everyone starts with, until they keep another. */
const STARTER: Owned = { id: "", pet: FIRST, place: null };

/** The coding app's own segment for its Inbox. */
export const INBOX_SEGMENT = "~inbox";

export interface MyPets {
	readonly pets: readonly Owned[];
	/** They have kept none yet. */
	readonly isNew: boolean;
	readonly send: Held<typeof Mine, typeof PETS>["plain"];
}

/** The person's pets, and what they may do with them; `undefined` until known, and for someone who isn't a person. */
export function useMine(): MyPets | undefined {
	const hold = useHeld(Mine, {}, PETS);

	if (hold.kind !== "ready") {
		return undefined;
	}

	const { pets, isNew } = hold.held.data;

	return { pets: isNew ? [STARTER] : pets, isNew, send: hold.held.plain };
}

/** The pets the person put away. */
export function useAway(): readonly Owned[] {
	const hold = useHeld(Mine, {}, AWAY);

	return hold.kind === "ready" ? hold.held.data.away : NOBODY;
}

const NOBODY: readonly Owned[] = [];

export interface PlaceHere {
	readonly place: WorkspaceId;
	readonly name: string;
	/** Itself and the places above it, the innermost first. */
	readonly above: readonly WorkspaceId[];
}

/** Every place the person sees, by path. */
export function usePlaces(): readonly PlaceHere[] {
	const hold = useHeld(RolePlaces, PLACES, LIST);
	const rows = hold.kind === "ready" ? hold.held.data.list.rows : undefined;

	return useMemo(
		() =>
			(rows ?? [])
				.filter(({ kind }) => kind !== Pi.name)
				.map(({ workspace, name, path }) => ({
					place: workspace,
					name: [...path.slice(1, -1).map((above) => above.name), name].join(" / "),
					above: [workspace, ...path.map((above) => above.workspace).toReversed()],
				}))
				.sort((a, b) => a.name.localeCompare(b.name)),
		[rows],
	);
}

/** The sessions, the last touched first. */
export function useSessions(): readonly SelectionRow[] | undefined {
	const me = useMe();
	const hold = useHeld(SelectionList, me?.kind === "person" ? EVERYWHERE : undefined, LIST);

	return hold.kind === "ready" ? hold.held.data.list.rows : undefined;
}

/** What waits in the person's Inbox and isn't on screen already, the oldest first. */
export function useAsked(): readonly RequestView[] {
	const me = useMe();
	const inbox = useHeld(RequestInbox, me?.kind === "person" ? {} : undefined, REVISION);
	const held = inbox.kind === "ready" ? inbox.held : undefined;
	const revision = held?.data.revision;
	const [rows, setRows] = useState<readonly RequestView[]>([]);
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction(held);
	const shown = useShown();

	useEffect(() => {
		if (held === undefined || revision === undefined) {
			return;
		}

		void overlap(async (ctx) => held.plain.actionablePage({ limit: ASKED_MAX }, ctx)).then((read) => {
			if (read.kind === "done") {
				setRows(read.value.rows);
			}
		});
	}, [held, revision, overlap]);

	return useMemo(() => {
		const isElsewhere = ({ workspace }: RequestView) => shown !== "inbox" && workspace !== shown;

		return rows.filter(isElsewhere).sort((a, b) => a.raisedAt - b.raisedAt);
	}, [rows, shown]);
}

/** The place the page shows, or that of the session it shows; else Pi itself, by the id that its models go by. */
export function usePlaceHere(): WorkspaceId | undefined {
	const shown = useShown();
	const hold = useHeld(RolePlaces, PLACES, LIST);
	const rows = hold.kind === "ready" ? hold.held.data.list.rows : [];
	const pi = rows.find(({ kind }) => kind === Pi.name)?.workspace ?? rows[0]?.path[0]?.workspace;

	return useSessions()?.find(({ row }) => row === shown)?.parent ?? (shown === "inbox" ? undefined : shown) ?? pi;
}

/** The workspace the page shows, or the Inbox. */
export function useShown(): WorkspaceId | "inbox" | undefined {
	const route = useRoute();

	if (route.kind !== "unknown" && route.piece[0] === INBOX_SEGMENT) {
		return "inbox";
	}

	return route.kind === "target" && route.target.kind === "workspace" ? route.target.workspace : undefined;
}

/** The runs that ended while this page was open, but for the session it shows, and how to be done with one. */
export function useEnded(rows: readonly SelectionRow[] | undefined): {
	readonly ended: readonly Ended[];
	readonly told: (one: Ended) => void;
	/** Tells of the next end of a run in this session, however short. */
	readonly promise: (session: WorkspaceId) => void;
} {
	const runs = useRef(new Runs());
	const [ended, setEnded] = useState<readonly Ended[]>([]);
	const shown = useShown();

	useEffect(() => {
		const more = runs.current
			.ended(rows ?? [], Date.now())
			.filter(({ session }) => session !== shown || document.hidden);

		if (more.length > 0) {
			setEnded((before) => [...before, ...more]);
		}
	}, [rows, shown]);

	const told = useCallback((one: Ended) => {
		setEnded((before) => before.filter((each) => each !== one));
	}, []);

	const promise = useCallback((session: WorkspaceId) => {
		runs.current.promise(session);
	}, []);

	return { ended, told, promise };
}
