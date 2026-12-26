// The plugin on the server: the plans, a value per thing, and the request type of a person's step.
import { defineFacet, forbidden } from "@earendil-works/pi-roam/v1";
import { serveRequestTypes, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Edited, PlanKind, type Step, Steps, YourStep } from "./contract.ts";
import { planPlugin } from "./plugin.ts";
import { changed, checked, commented, found, marked, newSteps } from "./src/edits.ts";
import { isClosed } from "./src/steps.ts";

const PlanSteps = planPlugin.thingValue(PlanKind, "steps", { version: 1, schema: Steps, empty: [] });

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [YourStep]);

	thingServer(host, PlanKind, {
		values: [PlanSteps],
		making: async ({ thing, input }, ctx) => {
			await PlanSteps.start(thing, checked(newSteps(input.steps)), ctx);
		},
		implement: ({ thing, caller, self }) => {
			const plan = PlanSteps.at(self, thing);
			const by = caller.kind === "agent" ? caller.session : null;

			type Ctx = Parameters<typeof plan.update>[1];

			const edit = async (write: (steps: Step[]) => Edited, ctx: Ctx): Promise<Edited> => {
				let withdraw: Edited["withdraw"] = [];

				await plan.update((steps) => {
					const edited = write(steps);
					withdraw = edited.withdraw;

					return edited.steps;
				}, ctx);

				return { steps: plan.value.value, withdraw };
			};

			return {
				steps: () => plan.value,
				mark: async (mark, ctx) => edit((steps) => marked(steps, mark, by), ctx),
				change: async (change, ctx) => edit((steps) => changed(steps, change, by), ctx),
				comment: async ({ step, text }, ctx) => plan.update((steps) => commented(steps, step, text), ctx),
				asked: async ({ step: id, request }, ctx) => {
					if (by === null) {
						throw forbidden("Only a session's agents ask for a step.");
					}

					const { steps: now } = await edit((steps) => {
						const step = found(steps, id);

						if (!isClosed(step) && step.request === undefined) {
							step.request = request;
						}

						return { steps, withdraw: [] };
					}, ctx);

					const step = found(now, id);

					return !isClosed(step) && step.request === request;
				},
			};
		},
	});
});
