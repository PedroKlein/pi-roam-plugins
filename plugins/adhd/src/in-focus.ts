// The sessions of a focus, as many as the person allows, and how to bring one in.
import type { SelectionRow, SessionId } from "@earendil-works/pi-roam/v1";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { Most } from "../contract.ts";
import { type FocusHere, idOfRow, useFocus, useParking, useSessions } from "./focus-here.ts";

export interface InFocus {
	readonly inFocus: readonly SelectionRow[];
	readonly most: number;
	readonly isFull: boolean;
	/** Takes `session` in, in place of another one, which gets parked. */
	readonly bring: (session: SessionId, inPlaceOf?: SessionId) => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useInFocus({ focus }: FocusHere): InFocus {
	const [, set] = useFocus();
	const [most] = usePreference(Most);
	const rows = useSessions();
	const parking = useParking();
	const bringing = useAction();
	const inFocus = focus.sessions.flatMap((id) => rows?.find((row) => idOfRow(row) === id) ?? []);

	const bring = async (session: SessionId, inPlaceOf?: SessionId) => {
		await bringing.run(async (context) => {
			const sessions =
				inPlaceOf === undefined
					? [...focus.sessions, session]
					: focus.sessions.map((each) => (each === inPlaceOf ? session : each));

			await set({ ...focus, sessions }, context);
			await parking?.send.take({ sessions: [session] }, context);

			const out = inFocus.find((row) => idOfRow(row) === inPlaceOf);

			if (out !== undefined) {
				await parking?.send.park({ sessions: [{ session: idOfRow(out), name: out.name }] }, context);
			}
		});
	};

	return { inFocus, most, isFull: inFocus.length >= most, bring, pending: bringing.pending, error: bringing.error };
}
