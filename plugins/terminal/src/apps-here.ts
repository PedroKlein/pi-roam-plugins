// The saved apps a session can open: its own place's and those of the places above it.
import { idOf, type SessionId, Workspace, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Held, useHeldEach, useThings } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { type App, AppsKind } from "../contract.ts";
import { nearestApps } from "./apps.ts";

const APPS = ["apps"] as const;
const INFO = ["info"] as const;

export type HeldApps = Held<(typeof AppsKind)["contract"], typeof APPS>;

/** The apps one place adds. */
export interface PlaceApps {
	readonly place: WorkspaceId;
	/** The place's name; nothing for the whole Pi. */
	readonly name: string | undefined;
	readonly held: HeldApps;
	/** Without those a nearer place replaces. */
	readonly apps: readonly App[];
}

/** The apps by place, the nearest first; nothing while they load. */
export function useAppsHere(session: SessionId): readonly PlaceApps[] | undefined {
	const things = useThings(session, { kind: AppsKind });
	const rows = things.kind === "ready" ? things.rows : undefined;

	const shown = useMemo(
		() =>
			(rows ?? []).flatMap((row) => {
				const thing = idOf(AppsKind, row);

				return thing === undefined || row.hidden || !row.letIn || !row.available
					? []
					: [{ thing, place: row.from ?? session }];
			}),
		[rows, session],
	);

	const holds = useHeldEach(
		AppsKind.contract,
		useMemo(() => shown.map(({ thing }) => ({ workspace: session, thing })), [shown, session]),
		APPS,
	);

	const places = useHeldEach(
		Workspace,
		useMemo(() => shown.map(({ place }) => ({ workspace: place })), [shown]),
		INFO,
	);

	if (rows === undefined || [...holds, ...places].some(({ kind }) => kind === "loading")) {
		return undefined;
	}

	const all = shown.flatMap(({ place }, at) => {
		const hold = holds[at];
		const around = places[at];

		if (hold?.kind !== "ready") {
			return [];
		}

		const info = around?.kind === "ready" ? around.held.data.info : undefined;

		return [
			{
				place,
				name: info === undefined || info.parent === null ? undefined : info.name,
				held: hold.held,
				apps: hold.held.data.apps,
			},
		];
	});

	return nearestApps(all).toReversed();
}
