// The plugin on the server: routines and their parts, the clock that runs them, the desk that makes them, and a
// session's wake-ups.
import { defineFacet, forbidden } from "@earendil-works/pi-roam/v1";
import { serveRequestTypes, serveSelections, thingInterface, workspaceServer } from "@earendil-works/pi-roam/v1/server";
import { RoutineTemplates } from "./contract.server.ts";
import {
	AllRoutines,
	Approve,
	Condition,
	LEAST,
	NewRoutine,
	Paused,
	Routine,
	Rules,
	SessionsHere,
	Told,
	Trigger,
	Work,
} from "./contract.ts";
import { serveAgents } from "./src/agent.ts";
import { serveChecks } from "./src/checks.ts";
import { serveClock } from "./src/clock.ts";
import { serveCommands } from "./src/command.ts";
import { serveDesk } from "./src/desk.ts";
import { serveEvents } from "./src/events.ts";
import { serveRules } from "./src/rules.ts";
import { serveSchedules } from "./src/schedules.ts";
import { serveShelf } from "./src/shelf.ts";
import { serveSteps } from "./src/steps.ts";
import { composeTemplates } from "./src/templates.ts";
import { serveWakeUps } from "./src/wake-ups.ts";
import { serveWatches } from "./src/watch.ts";

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [NewRoutine, Paused, Approve, Told]);
	serveSelections(host, [AllRoutines, SessionsHere]);
	host.serve(RoutineTemplates, { compose: composeTemplates });
	thingInterface(host, Trigger);
	thingInterface(host, Work);
	thingInterface(host, Condition);

	workspaceServer(host, Routine, {
		making: async ({ by, input: { setup = LEAST, on = false } }) => {
			if (by.kind !== "person") {
				throw forbidden("A person makes a routine: its runs work as them.");
			}

			return Promise.resolve({
				things: [{ kind: Rules, name: "Rules", input: { setup, on, person: by.person }, fixed: true }],
			});
		},
	});

	serveClock(host);
	serveRules(host);
	serveSchedules(host);
	serveChecks(host);
	serveEvents(host);
	serveWatches(host);
	serveAgents(host);
	serveCommands(host);
	serveSteps(host);
	serveShelf(host);
	serveWakeUps(host);
	serveDesk(host);
});
