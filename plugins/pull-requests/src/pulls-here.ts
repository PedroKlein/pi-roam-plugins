// The owner's pull requests on this page.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type Held, useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent } from "react";
import { type Now, type Pull, PullRequests } from "../contract.ts";
import { needsYou } from "./standing.ts";

const READ = ["now"] as const;
const EVERY_MS = 60_000;

export interface PullsHere extends Now {
	readonly act: Held<typeof PullRequests, typeof READ>["plain"];
}

/** `undefined` until known, and for everyone but the owner of this Pi. */
export function usePulls(): PullsHere | undefined {
	const hold = useHeld(PullRequests, {}, READ);

	return hold.kind === "ready" ? { ...hold.held.data.now, act: hold.held.plain } : undefined;
}

/** Those that `session` opened, what needs the person first. */
export function usePullsOf(
	session: SessionId,
): { readonly pulls: readonly Pull[]; readonly here: PullsHere } | undefined {
	const here = usePulls();
	const order = (pull: Pull) => Number(pull.mergedAt !== null) * 2 + Number(!needsYou(pull));

	return (
		here && {
			here,
			pulls: here.pulls
				.filter((pull) => pull.session?.id === session)
				.toSorted((a, b) => order(a) - order(b) || b.number - a.number),
		}
	);
}

/** Asks GitHub now and every minute, while this page is looked at. */
export function useLooking(act: PullsHere["act"] | undefined, find: boolean): void {
	const looking = useAction();
	const isKnown = act !== undefined;

	const look = useEffectEvent((withSessions: boolean) => {
		if (!document.hidden) {
			void looking.run(async (context) => act?.look({ find: withSessions }, context));
		}
	});

	useEffect(() => {
		if (!isKnown) {
			return undefined;
		}

		look(find);

		const timer = setInterval(() => {
			look(false);
		}, EVERY_MS);

		return () => {
			clearInterval(timer);
		};
	}, [isKnown, find]);
}
