// The one coordinator of a place, which may be archived.
import { type Context, type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useAction, useHost, useNames, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { PlaceCoordinator } from "../contract.ts";
import { useCoordinators } from "./threads.ts";

const CHILDREN = ["children"] as const;
const INFO = ["info"] as const;

export interface Found {
	readonly session: SessionId;
	readonly usedAt: number;
	readonly isArchived: boolean;
	/** Brings an archived one back; `undefined` for whoever may not. */
	readonly bringBack: ((context: Context) => Promise<unknown>) | undefined;
}

/** The coordinator of `place`; `null` when it has none, `undefined` until known. */
export function usePlaceCoordinator(place: WorkspaceId | undefined): Found | null | undefined {
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run } = useAction();
	const hold = useWorkspace(place, CHILDREN);
	const coordinators = useCoordinators(place);
	const isKnown = coordinators !== undefined;
	const own = coordinators?.[0];
	const [archived, setArchived] = useState<{ readonly of: WorkspaceId; readonly found: Found | null }>();
	const held = hold.kind === "ready" ? hold.held : undefined;
	const move = held?.can.move;
	const isNone = isKnown && own === undefined;

	useEffect(() => {
		if (place === undefined || !isNone) {
			return;
		}

		void run(async (context) =>
			host.root(async (ctx) => (await ctx.get(PlaceCoordinator, { place })).archived({}, ctx), context),
		).then((done) => {
			if (done.kind !== "done") {
				return;
			}

			const row = done.value;

			setArchived({
				of: place,
				found: row && {
					session: row.session,
					usedAt: row.archivedAt,
					isArchived: true,
					bringBack:
						move &&
						(async (context) =>
							move.archiveWorkspace(
								{ workspace: row.session as string as WorkspaceId, archived: false },
								context,
							)),
				},
			});
		});
	}, [place, isNone, run, host, move]);

	if (held === undefined || !isKnown) {
		return undefined;
	}

	if (own === undefined) {
		return archived !== undefined && archived.of === place ? archived.found : undefined;
	}

	const row = held.data.children.rows.find(({ workspace }) => sessionOf(workspace) === own);

	return {
		session: own,
		usedAt: row?.presence.kind === "present" ? row.presence.touchedAt : 0,
		isArchived: false,
		bringBack: undefined,
	};
}

/** What people call `place`; `undefined` until known. */
export function usePlaceName(place: WorkspaceId | undefined): string | undefined {
	const names = useNames();
	const hold = useWorkspace(place, INFO);

	return hold.kind === "ready" ? names.place(hold.held.data.info.kind, hold.held.data.info.name) : undefined;
}
