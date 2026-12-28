// The plugin on a session's worker: the agents' tools, the plans in their prompt, and the task that asks a person for
// their step.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { PlanKind } from "./contract.ts";
import { planPlugin } from "./plugin.ts";
import { AskPerson } from "./src/asking.ts";
import { planSection } from "./src/section.ts";
import { PLAN_DESCRIPTION, PLAN_INSTRUCTIONS, planTools } from "./src/tools.ts";

export default defineFacet((host, self) => {
	contribute(host, planPlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: planPlugin.id("agent"), tasks: [AskPerson] })]);
	});

	thingHarness(self, PlanKind, (plans, objects) => ({ prompt: [planSection(plans, objects)] }));
	thingTools(self, PlanKind, { description: PLAN_DESCRIPTION, instructions: PLAN_INSTRUCTIONS, tools: planTools });
});
