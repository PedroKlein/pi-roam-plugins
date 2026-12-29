// The plugin on the server: the sandboxes people pick, the sessions' boxes, and what moves a session into one.
import { defineFacet } from "@earendil-works/pi-roam/v1";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { ContainerParts, SessionContainers } from "./contract.server.ts";
import { serveBox } from "./src/box.ts";
import { RunnerHub } from "./src/hub.ts";
import { Boxes, serveBoxes } from "./src/kept.ts";
import { Relay } from "./src/relay.ts";
import { serveRunners } from "./src/runners.ts";
import { serveSandbox } from "./src/sandbox.ts";
import { contributeSettling } from "./src/settle.ts";

export default defineFacet((host, self) => {
	host.serve(ContainerParts, { compose: (table) => table.map(({ value }) => value) });
	const hub = new RunnerHub();
	const relay = new Relay();
	serveBoxes(host, hub);
	serveRunners(host, hub, relay);

	host.serve(SessionContainers, (_params, containers) => {
		const boxes = containers.get(Boxes, {});

		return { update: async ({ session }, ctx) => boxes.updateParts({ session }, ctx) };
	});

	serveBox(host, hub, relay);
	serveSandbox(host, hub);
	contributeSettling(host);

	self.contribute(SessionRemoved, async (session, ctx) => {
		await (await ctx.get(Boxes, {})).removed({ session }, ctx);
	});
});
