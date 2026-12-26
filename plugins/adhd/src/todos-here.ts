import { type Held, useHeld } from "@earendil-works/pi-roam/v1/web";
import { type Todo, Todos } from "../contract.ts";

const READ = ["todos"] as const;

/** The person's todo list, and what they may do with it. */
export interface TodosHere {
	readonly now: Todo | undefined;
	readonly next: readonly Todo[];
	/** Done in the last week, the newest first. */
	readonly done: readonly Todo[];
	readonly send: Held<typeof Todos, typeof READ>["plain"];
}

/** `undefined` until known, and for someone who isn't signed in as a person. */
export function useTodos(): TodosHere | undefined {
	const hold = useHeld(Todos, {}, READ);

	if (hold.kind !== "ready") {
		return undefined;
	}

	const { todos } = hold.held.data;
	const open = todos.filter(({ doneAt }) => doneAt === null);

	return {
		now: open.find(({ now }) => now),
		next: open.filter(({ now }) => !now),
		done: todos.filter(({ doneAt }) => doneAt !== null).sort((a, b) => (b.doneAt ?? 0) - (a.doneAt ?? 0)),
		send: hold.held.plain,
	};
}
