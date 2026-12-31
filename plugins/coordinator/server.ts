// The plugin on the server: the desks, what their threads report, and what they write to each other.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveRequestTypes, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Desks, SendLetter } from "./contract.ts";
import { serveDesks } from "./src/desk.ts";
import { serveLetters } from "./src/letters.ts";
import { serveOnePerPlace } from "./src/one-per-place.ts";
import { servePost } from "./src/post.ts";
import { serveReports } from "./src/reports.ts";
import { serveRoster } from "./src/roster.ts";
import { serveShelf } from "./src/shelf.ts";
import { serveStore } from "./src/store.ts";

export default defineFacet((host, self) => {
	serveSelections(host, [Desks]);
	serveStore(host);
	serveRoster(host);
	serveOnePerPlace(host);
	serveDesks(host);
	serveShelf(host);
	serveReports(host);
	serveRequestTypes(self, [SendLetter]);
	serveLetters(host);
	servePost(host);
});
