// The plugin on the server: the desks, and what their threads report.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Desks } from "./contract.ts";
import { serveDesks } from "./src/desk.ts";
import { serveReports } from "./src/reports.ts";
import { serveStore } from "./src/store.ts";

export default defineFacet((host) => {
	serveSelections(host, [Desks]);
	serveStore(host);
	serveDesks(host);
	serveReports(host);
});
