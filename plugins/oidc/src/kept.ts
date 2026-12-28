// What the plugin did in Roam, kept so it can take it back: the roles it gave groups, and whom it kept off This device.
import {
	arr,
	bool,
	EpochMs,
	type FacetHost,
	GroupId,
	method,
	nul,
	obj,
	oneOf,
	opt,
	Person,
	PersonId,
	type PiRoamPrincipal,
	type Static,
	str,
	union,
	until,
} from "@earendil-works/pi-roam/v1";
import { People, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { oidcPlugin } from "../plugin.ts";

const KeptGroup = obj({
	way: str(),
	name: str(),
	group: GroupId,
	/** The role at Global that the file gave it. */
	role: union([oneOf("viewer", "participant", "editor", "admin"), nul()]),
});

/** A group of a provider that Roam knows, because someone in it signed in. */
export type KeptGroup = Static<typeof KeptGroup>;

const Document = oidcPlugin.document("kept", {
	schema: obj({ groups: arr(KeptGroup), offDevice: arr(PersonId) }),
	version: 1,
	persist: true,
	checkpointWhen: () => true,
	initial: () => ({ groups: [], offDevice: [] }),
});

const Seen = obj({
	way: str(),
	/** Whether the provider answered when last asked; `null` until then. */
	answers: union([bool(), nul()]),
	askedAt: union([EpochMs, nul()]),
	/** Whether its last sign-in came without any groups claim. */
	noGroups: bool(),
});

/** What was last seen of a provider, since the server started. */
export type Seen = Static<typeof Seen>;

const SeenDocument = oidcPlugin.document("seen", {
	schema: obj({ providers: arr(Seen) }),
	version: 1,
	initial: () => ({ providers: [] }),
});

export const Kept = oidcPlugin.local("kept", {
	version: 1,
	params: {},
	members: {
		groups: arr(KeptGroup),
		offDevice: arr(PersonId),
		keepGroup: method(KeptGroup),
		keepOffDevice: method(obj({ person: PersonId, off: bool() })),
		seen: arr(Seen),
		/** A person's groups, each with the sign-in provider it comes from. */
		groupsOf: method(
			obj({ person: PersonId }),
			arr(obj({ group: GroupId, name: str(), source: union([str(), nul()]) })),
		),
		see: method(obj({ way: str(), answers: opt(bool()), noGroups: opt(bool()) })),
	},
});

export function serveKept(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Kept, (_params, self) => {
		const kept = self.document(Document);
		const seen = self.document(SeenDocument);
		const runtime = self.registry(ServerRuntime);

		return {
			groups: self.derive([kept], ([{ groups }]) => groups),
			offDevice: self.derive([kept], ([{ offDevice }]) => offDevice),
			keepGroup: async (group, ctx) => {
				await kept.change((draft) => {
					draft.groups = [...draft.groups.filter((other) => other.group !== group.group), group];
				}, ctx);

				return null;
			},
			keepOffDevice: async ({ person, off }, ctx) => {
				await kept.change((draft) => {
					draft.offDevice = [...draft.offDevice.filter((other) => other !== person), ...(off ? [person] : [])];
				}, ctx);

				return null;
			},
			groupsOf: async ({ person }, context) => {
				const owner = await (await context.get(People, {})).owner({}, context);

				// Only the person and the owners may read someone's groups, not even the server itself.
				const rows = await runtime.value.host.root(
					async (ctx) => (await until((await ctx.get(Person, { person })).groups, () => true, ctx)).rows,
					context,
					{ principal: { kind: "person", ...owner } },
				);

				return rows.map(({ group, name, source }) => ({
					group,
					name,
					source: source.kind === "plugin" ? (source.name ?? null) : null,
				}));
			},
			seen: self.derive([seen], ([{ providers }]) => providers),
			see: async ({ way, answers, noGroups }, ctx) => {
				await seen.change((draft) => {
					const before = draft.providers.find((other) => other.way === way);

					draft.providers = [
						...draft.providers.filter((other) => other.way !== way),
						{
							way,
							answers: answers ?? before?.answers ?? null,
							askedAt: answers === undefined ? (before?.askedAt ?? null) : (Date.now() as EpochMs),
							noGroups: noGroups ?? before?.noGroups ?? false,
						},
					];
				}, ctx);

				return null;
			},
		};
	});
}
