// Guard on the server: a place's rules, what is allowed in which session until when, and how often each rule's
// questions were answered yes.
import {
	arr,
	type Caller,
	type Ctx,
	callerKeyOf,
	defineFacet,
	epochNow,
	invalid,
	NO_TIME,
	obj,
	type PiRoamPrincipal,
	type RequestId,
	type SessionId,
	str,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { RequestOutcomeOf, SessionAccess, serveRequestTypes, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Approvals, type GuardAnswer, GuardKind, GuardSettings, Pass, Tally, Wait } from "./contract.ts";
import { guardPlugin } from "./plugin.ts";
import { withAction, withoutRule, withRule } from "./src/changes.ts";
import { type Answered, monthOf, tallied, withPasses } from "./src/passes.ts";

const SettingsValue = guardPlugin.thingValue(GuardKind, "settings", {
	version: 2,
	schema: GuardSettings,
	migrate: (old) => old as GuardSettings,
	empty: { actions: [], custom: [] },
});

const PassesValue = guardPlugin.thingValue(GuardKind, "passes", {
	version: 2,
	schema: arr(Pass),
	migrate: (old) => old as Pass[],
	empty: [],
});

const WaitsValue = guardPlugin.thingValue(GuardKind, "waits", { version: 1, schema: arr(Wait), empty: [] });

/** The tallies, and the requests already in them: a paused call may tell of its answer twice. */
const TalliesValue = guardPlugin.thingValue(GuardKind, "tallies", {
	version: 1,
	schema: obj({ rows: arr(Tally), counted: arr(str<RequestId>()) }),
	empty: { rows: [], counted: [] },
});

const COUNTED_MAX = 200;

export default defineFacet((host, self) => {
	serveRequestTypes(self, Object.values(Approvals));

	thingServer(host, GuardKind, {
		values: [SettingsValue, PassesValue, WaitsValue, TalliesValue],
		making: async ({ thing, input }, ctx) => {
			if (input.settings !== undefined) {
				await SettingsValue.start(thing, input.settings, ctx);
			}
		},
		implement: ({ thing, caller, granted, self: object }) => {
			const settings = SettingsValue.at(object, thing);
			const passes = PassesValue.at(object, thing);
			const waits = WaitsValue.at(object, thing);
			const tallies = TalliesValue.at(object, thing);

			return {
				settings: () => settings.value,
				passes: () => passes.value,
				waits: () => waits.value,
				tallies: () => object.derive([tallies.value], ([{ rows }]) => rows),
				setAction: async ({ rule, action }, ctx) =>
					settings.update((rules) => withAction(rules, rule, action), ctx),
				setApprovers: async ({ approvers }, ctx) => settings.update((now) => ({ ...now, approvers }), ctx),
				addRule: async ({ name, pattern }, ctx) =>
					settings.update((rules) => withRule(rules, uuidv7(), name, pattern), ctx),
				removeRule: async ({ rule }, ctx) => settings.update((rules) => withoutRule(rules, rule), ctx),
				takeBack: async ({ session, rules }, ctx) => {
					const anyone = granted.has("edit") || (await editsSession(session, caller, ctx));

					return passes.update((rows) => {
						const taken = rows.filter((row) => row.session === session && rules.includes(row.rule));

						if (!anyone && taken.some(({ person }) => caller.kind !== "person" || person !== caller.person)) {
							throw invalid("args", "Only whoever allowed this, or an Editor, can take it back.");
						}

						return rows.filter((row) => !taken.includes(row));
					}, ctx);
				},
				waiting: async ({ request, rules }, ctx) => {
					if (caller.kind !== "agent") {
						return null;
					}

					const { session } = caller;

					return waits.update(
						(rows) => [...rows.filter((row) => row.request !== request), { session, request, rules }],
						ctx,
					);
				},
				settled: async ({ request, rules }, ctx) => {
					const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;

					if (caller.kind !== "agent") {
						return null;
					}

					await waits.update((rows) => rows.filter((row) => row.request !== request), ctx);

					if (outcome.kind !== "resolved" && outcome.kind !== "declined") {
						return null;
					}

					const first = outcome.kind === "resolved" ? outcome.answers[0] : undefined;
					const answer = first?.answer as GuardAnswer | undefined;

					const answered: Answered = {
						session: caller.session,
						rules,
						by: first?.name ?? "",
						person: first?.person,
						at: epochNow(),
					};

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

/** Whether `caller` is at least Editor in `session`. */
async function editsSession(session: SessionId, caller: Caller, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const { answer } = await ctx.get(SessionAccess, { session, callerKey: callerKeyOf(caller) });

	return answer.value?.ticks.includes("configure") === true;
}
