// Tells the Send work plugin what every place is for, so that it finds the one a piece of work belongs in.
import {
	type Ctx,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	plugin,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { placesPlugin } from "../plugin.ts";
import { cachedLocalRepos, readInstructions } from "./machine.ts";
import { instructionsAt } from "./roam.ts";
import { PlacesStore } from "./store.ts";

const ABOUT_MAX = 2000;

/** Send work's own shape: a plugin declares again what it uses of another. */
interface PlaceNote {
	readonly workspace: WorkspaceId;
	readonly about: string;
	readonly repos: readonly { readonly identity: string; readonly path: string }[];
}

type PlaceNotesSource = (ctx: Ctx<PiRoamPrincipal>) => Promise<readonly PlaceNote[]>;

const PlaceNotes = plugin("pedroklein.send-work").registry<PlaceNotesSource, readonly PlaceNotesSource[]>(
	"place-notes",
	{ version: 1 },
);

export function tellPlaceNotes(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, placesPlugin.id("place-notes"), (self) => {
		self.contribute(PlaceNotes, async (ctx) => {
			const rows = await (await ctx.get(PlacesStore, {})).all({}, ctx);
			const local = await cachedLocalRepos().catch(() => []);

			return Promise.all(
				rows.map(async ({ workspace, configFolder, memory, repos }) => {
					const at = workspace as WorkspaceId;

					const instructions =
						configFolder === ""
							? await instructionsAt(at, ctx)
							: await readInstructions(configFolder).catch(() => "");

					return {
						workspace: at,
						about: [memory, instructions]
							.filter((text) => text !== "")
							.join("\n")
							.slice(0, ABOUT_MAX),
						repos: repos.map((identity) => ({
							identity,
							path: local.find((repo) => repo.identity === identity)?.path ?? "",
						})),
					};
				}),
			);
		});
	});
}
