// Writing anything down: it is kept first, as not sorted, and then the model of the session on the page finds its place.
import { BACKGROUND_CONTEXT, type Context, type SessionId, until, uuidv7 } from "@earendil-works/pi-roam/v1";
import { useHost } from "@earendil-works/pi-roam/v1/web";
import { useSyncExternalStore } from "react";
import { Desk } from "../contract.ts";
import { askHelper } from "./ask-helper.ts";
import { today } from "./days.ts";
import { useDesk } from "./desk-here.ts";
import { useSessionHere } from "./session-here.ts";

interface Fresh {
	readonly id: string;
	readonly isSorting: boolean;
	/** Whether to say where it went: on the Desk a person sees it. */
	readonly isTold: boolean;
}

let fresh: Fresh | undefined;
const listeners = new Set<() => void>();

/** What was written down last. */
export function useFresh(): Fresh | undefined {
	return useSyncExternalStore(subscribe, read, read);
}

/** Keeps a text; `undefined` until it can. */
export function useKeep(isTold: boolean): ((text: string, context: Context) => Promise<void>) | undefined {
	const desk = useDesk();
	const from = useSessionHere();
	const host = useHost();

	if (desk === undefined) {
		return undefined;
	}

	const sort = async (id: string, text: string, session: SessionId) => {
		const sorted = await askHelper(host, session, async (helper, ctx) => helper.sort({ text, today: today() }, ctx));

		await host.root(async (ctx) => {
			const { kept, move } = await ctx.get(Desk, {});
			const now = (await until(kept, () => true, ctx)).find((each) => each.id === id);

			if (sorted !== undefined && now?.drawer === "unsorted") {
				await move({ id, ...sorted }, ctx);
			}
		}, BACKGROUND_CONTEXT);
	};

	return async (text, context) => {
		const id = uuidv7();
		set({ id, isSorting: from !== undefined, isTold });
		await desk.send.keep({ id, drawer: "unsorted", parts: [text], from: from ?? null }, context);

		if (from !== undefined) {
			const sorted = () => {
				if (fresh?.id === id) {
					set({ id, isSorting: false, isTold });
				}
			};

			sort(id, text, from.session).then(sorted, sorted);
		}
	};
}

function set(next: Fresh): void {
	fresh = next;

	for (const listener of listeners) {
		listener();
	}
}

function read(): Fresh | undefined {
	return fresh;
}

function subscribe(changed: () => void): () => void {
	listeners.add(changed);

	return () => {
		listeners.delete(changed);
	};
}
