// Which programs and systems are on this device, looked up for an owner.
import { useAction, useHost, useMe } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useState } from "react";
import { Bench } from "../contract.ts";
import type { Need } from "./catalog.ts";

export interface Checks {
	/** `undefined` until it is known. */
	readonly isHere: (need: Need) => boolean | undefined;
	readonly again: (need: Need) => void;
	readonly pending: boolean;
	readonly error: string | undefined;
}

/** Looks up each of `needs` once, as several plugins share one. */
export function useChecks(needs: readonly Need[]): Checks {
	const host = useHost();
	const me = useMe();
	const isOwner = me?.kind === "person" && me.owner;
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap, pending, error } = useAction();
	const [known, setKnown] = useState<Readonly<Partial<Record<Need, boolean>>>>({});
	const all = isOwner ? [...new Set(needs)].join(" ") : "";

	const again = useCallback(
		(need: Need) => {
			void overlap(async (context) =>
				host.root(async (ctx) => (await ctx.get(Bench, {})).check({ need }, ctx), context),
			).then((answer) => {
				if (answer.kind === "done") {
					setKnown((before) => ({ ...before, [need]: answer.value }));
				}
			});
		},
		[host, overlap],
	);

	useEffect(() => {
		for (const need of all.split(" ").filter((each) => each !== "")) {
			again(need as Need);
		}
	}, [all, again]);

	return { isHere: (need) => known[need], again, pending, error };
}
