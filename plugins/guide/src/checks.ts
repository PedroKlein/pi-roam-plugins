// What the plugins that are on need of this device, looked up for an owner each time Guide opens.
import type { Static } from "@earendil-works/pi-roam/v1";
import { useAction, useHost, useMe } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useState } from "react";
import { Bench, type Checked } from "../contract.ts";
import type { PluginId } from "./catalog.ts";

export interface Checks {
	/** `undefined` until it is known. */
	readonly of: (id: PluginId) => readonly Static<typeof Checked>[] | undefined;
	readonly again: (id: PluginId) => void;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useChecks(ids: readonly PluginId[]): Checks {
	const host = useHost();
	const me = useMe();
	const isOwner = me?.kind === "person" && me.owner;
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap, pending, error } = useAction();
	const [known, setKnown] = useState<Readonly<Partial<Record<PluginId, readonly Static<typeof Checked>[]>>>>({});
	const all = isOwner ? ids.join(" ") : "";

	const again = useCallback(
		(id: PluginId) => {
			void overlap(async (context) =>
				host.root(async (ctx) => (await ctx.get(Bench, {})).check({ id }, ctx), context),
			).then((answer) => {
				if (answer.kind === "done") {
					setKnown((before) => ({ ...before, [id]: answer.value }));
				}
			});
		},
		[host, overlap],
	);

	useEffect(() => {
		for (const id of all.split(" ").filter((each) => each !== "")) {
			again(id as PluginId);
		}
	}, [all, again]);

	return { of: (id) => known[id], again, pending, error };
}
