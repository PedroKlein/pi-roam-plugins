// The schedule of a routine, a trigger whose starts say nothing but the time.
import {
	type FacetHost,
	invalid,
	type JsonValue,
	obj,
	type PiRoamPrincipal,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { Schedule, When } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { nextAfter, whenProblem } from "./schedule.ts";
import { whenWords } from "./when-words.ts";

const Times = obj({ when: When, zone: str() });

type Times = Static<typeof Times> & JsonValue;

const TimesValue = routinesPlugin.thingValue(Schedule, "times", {
	version: 1,
	schema: Times,
	empty: { when: { kind: "every", minutes: 1440 }, zone: "UTC" },
});

/** Serves every schedule. */
export function serveSchedules(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Schedule, {
		values: [TimesValue],
		making: async ({ thing, input }, ctx) => {
			await TimesValue.start(thing, checked(input), ctx);
		},
		implement: ({ thing, self }) => {
			const times = TimesValue.at(self, thing);

			return {
				label: () => self.derive([times.value], ([{ when }]) => whenWords(when)),
				times: () => times.value,
				setTimes: async (next, ctx) => times.update(() => checked(next), ctx),
				look: async ({ since, now }) => {
					const { when, zone } = times.value.value;
					const due = nextAfter(when, zone, since);
					const passed = due !== undefined && due <= now;

					return Promise.resolve({
						starts: passed ? [{ key: String(due), title: whenWords(when), text: "" }] : [],
						again: nextAfter(when, zone, now) ?? 0,
					});
				},
			};
		},
	});
}

/** `times`, or why not. */
export function checked(times: Times): Times {
	const problem = whenProblem(times.when, times.zone);

	if (problem !== undefined) {
		throw invalid("args", problem);
	}

	return times;
}
