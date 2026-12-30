// What a person has filled in so far, by form: the form and its details beside the chat show and change the same. Pi
// Roam drops a form's draft when the page leaves it, this stays. Gone with a reload.
import type { RequestId } from "@earendil-works/pi-roam/v1";
import { useSyncExternalStore } from "react";
import type { AskAnswer } from "../contract.ts";
import type { Spot } from "./details-spot.ts";

interface Filling {
	readonly answer?: AskAnswer;
	/** Whether a vote already sent is being changed. */
	readonly again?: boolean;
	/** What the details beside the chat show of the form, while they are open. */
	readonly beside?: Spot | undefined;
	/** What the person last asked to have explained: only a press may spend a model request. */
	readonly explain?: Pick<Spot, "question" | "option">;
}

const NOTHING: Filling = {};
const fillings = new Map<RequestId, Filling>();
const listeners = new Set<() => void>();

export function useFilling(request: RequestId): Filling {
	return useSyncExternalStore(subscribe, () => fillings.get(request) ?? NOTHING);
}

export function fill(request: RequestId, filling: Filling): void {
	fillings.set(request, { ...fillings.get(request), ...filling });

	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);

	return () => {
		listeners.delete(listener);
	};
}
