import { readFile } from "node:fs/promises";
import { defineFacet, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { PlaceNotes } from "../../plugins/send-work/src/place-notes.ts";

interface Note {
	readonly workspace: WorkspaceId;
	readonly about: string;
	readonly repos: { readonly identity: string; readonly path: string }[];
}

export default defineFacet((host) => {
	host.serve(PlaceNotes, () => ({
		all: async () => {
			const file = process.env["PLACE_NOTES"];

			return file === undefined ? [] : (JSON.parse(await readFile(file, "utf8")) as Note[]);
		},
	}));
});
