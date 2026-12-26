import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type Held, useHeld } from "@earendil-works/pi-roam/v1/web";
import { Desk, type Kept } from "../contract.ts";
import { useToday } from "./days.ts";

const READ = ["kept"] as const;

/** Everything the person kept, by where it is, and what they may do with it. */
export interface DeskHere {
	readonly all: readonly Kept[];
	readonly unsorted: readonly Kept[];
	readonly now: Kept | undefined;
	/** To do, the newest first. */
	readonly next: readonly Kept[];
	/** Out of sight until their day, the soonest first. */
	readonly coming: readonly Kept[];
	/** To remember, the newest first. */
	readonly remember: readonly Kept[];
	/** Messages and notes, by their session. */
	readonly waiting: ReadonlyMap<SessionId, readonly Kept[]>;
	/** Done in the last week, the newest first. */
	readonly done: readonly Kept[];
	readonly send: Held<typeof Desk, typeof READ>["plain"];
}

/** `undefined` until known, and for someone who isn't signed in as a person. */
export function useDesk(): DeskHere | undefined {
	const hold = useHeld(Desk, {}, READ);
	const today = useToday();

	if (hold.kind !== "ready") {
		return undefined;
	}

	const { kept: all } = hold.held.data;
	const open = all.filter(({ doneAt }) => doneAt === null);
	const todos = open.filter(({ drawer }) => drawer === "todo");
	const isHere = ({ day }: Kept) => day === null || day <= today;
	const since = ({ day, keptAt }: Kept) => Math.max(keptAt, day === null ? 0 : Date.parse(day));

	return {
		all,
		unsorted: open.filter(({ drawer }) => drawer === "unsorted"),
		now: todos.find(({ now }) => now),
		next: todos.filter((todo) => !todo.now && isHere(todo)).sort((a, b) => since(b) - since(a)),
		coming: todos
			.filter((todo) => !todo.now && !isHere(todo))
			.sort((a, b) => (a.day ?? "").localeCompare(b.day ?? "")),
		remember: open.filter(({ drawer }) => drawer === "remember").reverse(),
		waiting: waitingIn(open),
		done: all.filter(({ doneAt }) => doneAt !== null).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)),
		send: hold.held.plain,
	};
}

function waitingIn(open: readonly Kept[]): ReadonlyMap<SessionId, readonly Kept[]> {
	const waiting = new Map<SessionId, Kept[]>();

	for (const kept of open) {
		if (kept.from !== null && (kept.drawer === "message" || kept.drawer === "note")) {
			const { session } = kept.from;
			waiting.set(session, [...(waiting.get(session) ?? []), kept]);
		}
	}

	return waiting;
}
