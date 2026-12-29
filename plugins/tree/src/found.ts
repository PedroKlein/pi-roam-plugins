// What the session's worker finds for the words in the search field, a moment after the last key.
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import type { Found } from "../contract.ts";
import type { ChatTree } from "./chat-tree.ts";

const PAUSE_MS = 150;

type ByTurn = ReadonlyMap<Found["turn"], Found>;

const NONE: ByTurn = new Map();

/** The messages that hold `words`, themselves or in their answer, by entry; none without words. */
export function useFound({ held, branches }: ChatTree, words: string): { found: ByTurn; error: string | undefined } {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { run, error } = useAction(held);
	const [found, setFound] = useState(NONE);

	useEffect(() => {
		if (words === "" || branches.length === 0) {
			return undefined;
		}

		let isOver = false;

		const timer = setTimeout(() => {
			void run(async (context) => held.can.read?.find({ words }, context)).then((asked) => {
				if (!isOver && asked.kind === "done") {
					setFound(new Map(asked.value?.map((each) => [each.turn, each])));
				}
			});
		}, PAUSE_MS);

		return () => {
			isOver = true;
			clearTimeout(timer);
		};
	}, [run, held, words, branches]);

	return { found: words === "" ? NONE : found, error };
}
