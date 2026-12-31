// The server doing something as one of its people, so that Pi Roam's own rules say what they may.
import type { Context, Ctx, JsonValue, PersonId, PiRoamPrincipal, Preference } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import type { ServerRuntime } from "@earendil-works/pi-roam/v1/server";

export type ServerHost = ServerRuntime["host"];

export type Root = Ctx<PiRoamPrincipal>;

export async function asPerson<T>(
	host: ServerHost,
	person: PersonId,
	work: (ctx: Root) => Promise<T>,
	context: Context,
): Promise<T> {
	return host.root(work, context, { principal: { kind: "person", person, name: "" } });
}

export async function preferenceOf<T extends JsonValue>(
	host: ServerHost,
	person: PersonId,
	preference: Preference<T>,
	context: Context,
): Promise<T> {
	return asPerson(
		host,
		person,
		async (ctx) => {
			const watch = await (await ctx.get(MyPreferences, { key: preference.name })).current.watch(ctx);
			await watch.stop();

			return readPreferenceValue(preference, watch.value);
		},
		context,
	);
}
