// The routines a session's agents may start, in their prompt. Without any it gets no text.
import { agentTool, withTicks } from "@earendil-works/pi-roam/v1";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Callable, Desk } from "../contract.ts";
import { NEW_ROUTINE } from "./tools.ts";

const MOST = 10;

/** They are the nearest desk's: the place's own. */
export function callableSection(things: readonly HeldThing<typeof Desk>[]): PromptSection {
	return {
		key: "pedroklein-routines",
		render: async (_at, context) => {
			const nearest = things.at(-1);
			const desk = nearest === undefined ? undefined : withTicks(nearest.ref, "draft");

			if (desk === undefined) {
				return undefined;
			}

			const all = await chord(async (ctx) => desk.callable({}, ctx), context);

			if (all.length === 0) {
				return undefined;
			}

			return [
				"Routines of this place that you may start. When a person asks now for what one of them does, start it instead " +
					"of doing it yourself, from a codemode script, then end your turn: how it ended comes as a message.",
				...all.slice(0, MOST).map(({ routine, name, asks }) => `- ${name}: \`${callOf(routine, asks)}\``),
				...(all.length > MOST ? [`${String(all.length - MOST)} more: ${agentTool(Desk.name, "list")}.`] : []),
				"They do only what their names say. What should happen regularly, or whenever something else happens, is a new " +
					`routine: ${NEW_ROUTINE}.`,
			].join("\n");
		},
	};
}

/** The whole call, since models guess at one that is only described. */
function callOf(routine: string, asks: Callable["asks"]): string {
	const values = asks.map(({ key, label }) => `{ key: "${key}", value: "<${label}>" }`).join(", ");

	return `await tools.${agentTool(Desk.name, "run")}({ routine: "${routine}", values: [${values}] })`;
}
