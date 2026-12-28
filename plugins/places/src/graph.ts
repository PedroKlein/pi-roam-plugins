import { useEffect, useState } from "react";
import type { PlaceNode } from "./joins.ts";
import { useOverlap } from "./overlap.ts";
import type { IndexHeld } from "./place-screen.tsx";

/** Every place the person may see with what connects it, read again when `changed` does; none while it loads. */
export function useGraph(index: IndexHeld, changed: string): readonly PlaceNode[] {
	const { overlap } = useOverlap(index);
	const [graph, setGraph] = useState<readonly PlaceNode[]>([]);
	const read = index.can.read;

	// biome-ignore lint/correctness/useExhaustiveDependencies: `changed` isn't read, it says when to read again.
	useEffect(() => {
		let live = true;

		if (read !== undefined) {
			void overlap(async (ctx) => read.graph({}, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setGraph(result.value);
				}
			});
		}

		return () => {
			live = false;
		};
	}, [read, overlap, changed]);

	return graph;
}
