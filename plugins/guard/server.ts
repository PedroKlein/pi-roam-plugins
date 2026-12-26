// Guard on the server: a place's rules, what is allowed in which session until when, and how often each rule's
// questions were answered yes.
import { arr, defineFacet, epochNow, NO_TIME, obj, type RequestId, str, uuidv7 } from "@earendil-works/pi-roam/v1";
import { RequestOutcomeOf, serveRequestTypes, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Approval, type GuardAnswer, GuardKind, GuardSettings, Pass, Tally } from "./contract.ts";
import { guardPlugin } from "./plugin.ts";
import { withAction, withoutRule, withRule } from "./src/changes.ts";
import { type Answered, monthOf, tallied, withPasses } from "./src/passes.ts";

const SettingsValue = guardPlugin.thingValue(GuardKind, "settings", {
	version: 1,
	schema: GuardSettings,
	empty: { actions: [], custom: [] },
});

const PassesValue = guardPlugin.thingValue(GuardKind, "passes", { version: 1, schema: arr(Pass), empty: [] });

/** The tallies, and the requests already in them: a paused call may tell of its answer twice. */
const TalliesValue = guardPlugin.thingValue(GuardKind, "tallies", {
	version: 1,
	schema: obj({ rows: arr(Tally), counted: arr(str<RequestId>()) }),
	empty: { rows: [], counted: [] },
});

const COUNTED_MAX = 200;

export default defineFacet((host, self) => {
	serveRequestTypes(self, [Approval]);

	thingServer(host, GuardKind, {
		values: [SettingsValue, PassesValue, TalliesValue],
		making: async ({ thing, input }, ctx) => {
			if (input.settings !== undefined) {
				await SettingsValue.start(thing, input.settings, ctx);
			}
		},
		implement: ({ thing, caller, self: object }) => {
			const settings = SettingsValue.at(object, thing);
			const passes = PassesValue.at(object, thing);
			const tallies = TalliesValue.at(object, thing);

			return {
				settings: () => settings.value,
				passes: () => passes.value,
				tallies: () => object.derive([tallies.value], ([{ rows }]) => rows),
				setAction: async ({ rule, action }, ctx) =>
					settings.update((rules) => withAction(rules, rule, action), ctx),
				addRule: async ({ name, pattern }, ctx) =>
					settings.update((rules) => withRule(rules, uuidv7(), name, pattern), ctx),
				removeRule: async ({ rule }, ctx) => settings.update((rules) => withoutRule(rules, rule), ctx),
				takeBack: async ({ session, rules }, ctx) =>
					passes.update((rows) => rows.filter((row) => row.session !== session || !rules.includes(row.rule)), ctx),
				settled: async ({ request, rules }, ctx) => {
					const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;

					if (caller.kind !== "agent" || (outcome.kind !== "resolved" && outcome.kind !== "declined")) {
						return null;
					}

					const first = outcome.kind === "resolved" ? outcome.answers[0] : undefined;
					const answer = first?.answer as GuardAnswer | undefined;
					const answered: Answered = { session: caller.session, rules, by: first?.name ?? "", at: epochNow() };

					if (answer?.decision === "session") {
						await passes.update((rows) => withPasses(rows, answered, answer.until ?? NO_TIME), ctx);
					}

					return tallies.update(({ rows, counted }) => {
						if (counted.includes(request)) {
							return { rows, counted };
						}

						const allowed = answer !== undefined && answer.decision !== "deny";

						return {
							rows: tallied(rows, answered.rules, monthOf(answered.at), allowed),
							counted: [...counted, request].slice(-COUNTED_MAX),
						};
					}, ctx);
				},
			};
		},
	});
});
