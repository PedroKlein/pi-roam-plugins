// What every place is for, for other plugins' server code: Send work finds with it where a piece of work belongs.
import type { FacetHost, PiRoamPrincipal, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PlaceNotes } from "../contract.server.ts";
import { cachedLocalRepos } from "./machine.ts";
import { instructionsAt } from "./roam.ts";
import { PlacesStore } from "./store.ts";

const ABOUT_MAX = 2000;

export function servePlaceNotes(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(PlaceNotes, () => ({
		all: async (_args, ctx) => {
			const rows = await (await ctx.get(PlacesStore, {})).all({}, ctx);
			const local = await cachedLocalRepos().catch(() => []);

			return Promise.all(
				rows.map(async (row) => {
					const { workspace, memory, repos } = row;
					const instructions = await instructionsAt(row, ctx);

					return {
						workspace: workspace as WorkspaceId,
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
		},
	}));
}
