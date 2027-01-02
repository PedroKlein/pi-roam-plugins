// What a person has filled in so far, by form: the form and its details beside the chat show and change the same. Pi
// Roam drops a form's draft when the page leaves it, this stays. Gone with a reload.
import type { RequestId } from "@earendil-works/pi-roam/v1";
import { plugin, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useCallback } from "react";
import type { AskAnswer } from "../contract.ts";
import { askPlugin } from "../plugin.ts";
import type { Spot } from "./details-spot.ts";

type Filling = Readonly<{
	answer?: AskAnswer;
	/** Whether a vote already sent is being changed. */
	again?: boolean;
	/** What the details beside the chat show of the form, while they are open. */
	beside?: Spot | undefined;
	/** What the person last asked to have explained: only a press may spend a model request. */
	explain?: Pick<Spot, "question" | "option">;
}>;

const Fillings = plugin(askPlugin.name).pageSlot<Filling>("filling", { initial: {} });

/** What is filled in of `request`'s form, and what changes some of it. */
export function useFilling(request: RequestId): readonly [Filling, (some: Filling) => void] {
	const [filling, set] = usePageSlot(Fillings, request);

	const fill = useCallback(
		(some: Filling) => {
			set((before) => ({ ...before, ...some }));
		},
		[set],
	);

	return [filling, fill];
}
