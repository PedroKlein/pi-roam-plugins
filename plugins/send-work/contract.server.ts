// What other plugins' server code gives Send work.
import type { Ctx, PiRoamPrincipal, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { sendWorkPlugin } from "./plugin.ts";

/** What a place is for, in the words of the plugin that made it. */
export interface PlaceNote {
	readonly workspace: WorkspaceId;
	readonly about: string;
	/** Its repos as `host/owner/repo`, each with its folder on This device (`""`: not there). */
	readonly repos: readonly { readonly identity: string; readonly path: string }[];
}

/** Tells of a plugin's places, asked as the server: only what is said of places the person may open is used. */
export type PlaceNotesSource = (ctx: Ctx<PiRoamPrincipal>) => Promise<readonly PlaceNote[]>;

export const PlaceNotes = sendWorkPlugin.registry<PlaceNotesSource, readonly PlaceNotesSource[]>("place-notes", {
	version: 1,
});
