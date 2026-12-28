// The plugin on the server: the plans, a value per thing, and the request type of a person's step.
import {
	type Caller,
	type Ctx,
	defineFacet,
	forbidden,
	invalid,
	type PersonId,
	type PiRoamPrincipal,
	type RequestId,
} from "@earendil-works/pi-roam/v1";
import { People, RequestOutcomeOf, serveRequestTypes, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Edited, type NewStep, PlanKind, type Step, Steps, type Who, YourStep } from "./contract.ts";
import { planPlugin } from "./plugin.ts";
import { changed, checked, commented, found, marked, newSteps } from "./src/edits.ts";
import { isClosed } from "./src/steps.ts";

const PlanSteps = planPlugin.thingValue(PlanKind, "steps", {
	version: 2,
	schema: Steps,
	migrate: (old) => old as Step[],
	empty: [],
});

type ServerCtx = Ctx<PiRoamPrincipal>;

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [YourStep]);

	thingServer(host, PlanKind, {
		values: [PlanSteps],
		making: async ({ thing, input }, ctx) => {
			await PlanSteps.start(thing, checked(newSteps(input.steps, await peopleOf(input.steps, ctx))), ctx);
		},
		implement: ({ thing, caller, self }) => {
			const plan = PlanSteps.at(self, thing);
			const by = caller.kind === "agent" ? caller.session : null;

			const edit = async (write: (steps: Step[]) => Edited, ctx: ServerCtx): Promise<Edited> => {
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
				mark: async (mark, ctx) => {
					const { request } = found(plan.value.value, mark.step);
					const doneBy = by === null ? await whoIs(caller, ctx) : await whoAnswered(request, ctx);

					return edit((steps) => marked(steps, mark, by, doneBy), ctx);
				},
				change: async (change, ctx) => {
					const people = await peopleOf([...(change.add ?? []), ...(change.edit ?? [])], ctx);

					return edit((steps) => changed(steps, change, by, people), ctx);
				},
				comment: async ({ step, text }, ctx) => {
					const author = await whoIs(caller, ctx);

					return plan.update((steps) => commented(steps, step, text, author), ctx);
				},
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

async function whoIs(caller: Caller, ctx: ServerCtx): Promise<Who | undefined> {
	return caller.kind === "person" ? named(caller.person, ctx) : undefined;
}

async function named(person: PersonId, ctx: ServerCtx): Promise<Who | undefined> {
	return (await (await ctx.get(People, {})).named({ person }, ctx)) ?? undefined;
}

/** Who answered `request`; nobody while it is open. */
async function whoAnswered(request: RequestId | undefined, ctx: ServerCtx): Promise<Who | undefined> {
	if (request === undefined) {
		return undefined;
	}

	const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;

	if (outcome.kind === "declined") {
		return { person: outcome.by, name: outcome.name ?? "" };
	}

	const first = outcome.kind === "resolved" ? outcome.answers[0] : undefined;

	return first === undefined ? undefined : { person: first.person, name: first.name ?? "" };
}

/** The people that steps name by id, as the tools and the page do. */
async function peopleOf(steps: readonly Pick<NewStep, "who">[], ctx: ServerCtx): Promise<Map<string, Who>> {
	const people = new Map<string, Who>();

	for (const { who } of steps) {
		if (who !== undefined && !people.has(who)) {
			const person = await named(who as PersonId, ctx);

			if (person === undefined) {
				throw invalid("args", `Nobody here has the id "${who}".`);
			}

			people.set(who, person);
		}
	}

	return people;
}
