// What the others see of a deck, and seeing what one of them does.
import { useEvents } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent } from "react";
import type { Room } from "../artifacts/web.tsx";
import { SLIDE } from "../contract.ts";

const AGAIN_MS = 2000;

/** Tells the others which slide one sees, and goes where the one followed goes. */
export function useFollowing(
	{ people, talk, move }: Room,
	slide: string | undefined,
	following: string | undefined,
	go: (slide: string) => void,
): void {
	const tell = useEffectEvent(() => {
		if (slide !== undefined) {
			move({ kind: "sees", page: slide, area: { x: 0, y: 0, ...SLIDE } });
		}
	});

	// biome-ignore lint/correctness/useExhaustiveDependencies: another slide is what to tell.
	useEffect(() => {
		if (!people.isShared) {
			return undefined;
		}

		tell();

		const again = setInterval(() => {
			tell();
		}, AGAIN_MS);

		return () => {
			clearInterval(again);
		};
	}, [people.isShared, slide]);

	useEvents(talk.can.read?.motion, ({ value: { key, moving } }) => {
		if (key === following && moving.kind === "sees" && moving.page !== slide) {
			go(moving.page);
		}
	});
}
