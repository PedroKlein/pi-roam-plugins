import { readFile } from "node:fs/promises";
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { type PlaceNote, PlaceNotes } from "../../plugins/send-work/contract.server.ts";

export default defineFacet((host) => {
	contribute(host, "pedroklein.place-notes.file", (self) => {
		self.contribute(PlaceNotes, async () => {
			const file = process.env["PLACE_NOTES"];

			return file === undefined ? [] : (JSON.parse(await readFile(file, "utf8")) as readonly PlaceNote[]);
		});
	});
});
