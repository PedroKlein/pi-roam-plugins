// Terminal on the server: the apps of each place, and which repos a session's workstream has.
import { allow, arr, constant, defineFacet, deny, invalid } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { App, AppsKind, WorkstreamOf } from "./contract.ts";
import { terminalPlugin } from "./plugin.ts";
import { STARTERS, withCtrlKeys } from "./src/apps.ts";
import { WorkstreamRepos } from "./src/places.ts";

const APPS_MAX = 100;

/** Without Places nobody serves them, and a request would wait for it. */
const PLACES_ANSWERS_IN = { readyTimeout: 500 };

const AppsValue = terminalPlugin.thingValue(AppsKind, "saved", {
	version: 2,
	schema: arr(App),
	empty: [],
	migrate: (old) => withCtrlKeys(old as App[]),
});

export default defineFacet((host) => {
	thingServer(host, AppsKind, {
		values: [AppsValue],
		making: async ({ thing, input }, ctx) => {
			const { starters = false, first } = input;
			await AppsValue.start(thing, [...(starters ? STARTERS : []), ...(first === undefined ? [] : [first])], ctx);
		},
		implement: ({ thing, self }) => {
			const apps = AppsValue.at(self, thing);

			return {
				apps: () => apps.value,
				save: async ({ app }, ctx) =>
					apps.update((all) => {
						const at = all.findIndex(({ id }) => id === app.id);

						if (all.some(({ id, name }) => id !== app.id && name === app.name)) {
							throw invalid("args", `There is an app named ${app.name} here already.`);
						}

						if (at < 0 && all.length >= APPS_MAX) {
							throw invalid("args", `A place holds at most ${String(APPS_MAX)} apps.`);
						}

						return at < 0 ? [...all, app] : all.with(at, app);
					}, ctx),
				remove: async ({ id }, ctx) => apps.update((all) => all.filter((app) => app.id !== id), ctx),
			};
		},
	});

	host.serve(
		WorkstreamOf,
		({ session }) => ({
			repos: async (_args, ctx) => {
				const places = await ctx.get(WorkstreamRepos, {}, PLACES_ANSWERS_IN).catch(() => undefined);

				return places === undefined ? null : places.of({ session }, ctx);
			},
		}),
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "server" || (principal.kind === "worker" && principal.session === session)
						? allow({})
						: deny("terminal: only for the session's own worker"),
				),
		},
	);
});
