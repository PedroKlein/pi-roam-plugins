// How built pages compared with a mockup's screens: the last check of each. The store has the name of the looks that were
// kept beside them, and reads those once more to hand them over to Artifacts.
import {
	arr,
	editor,
	eq,
	type FacetHost,
	type IdOf,
	invalid,
	json,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	union,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { Style, System } from "../artifacts/looks.ts";
import { Check, MockupId, Picture, ScreenId } from "../contract.ts";
import { messages } from "../messages.ts";
import { mockupsPlugin } from "../plugin.ts";

const ROWS_MAX = 1000;

const Checks = mockupsPlugin.table("checks", {
	version: 1,
	columns: { mockup: MockupId, screen: str(), data: json(Check, { version: 1 }), picture: str() },
	key: ["mockup", "screen"],
});

/** A design system from before Artifacts had them. */
export const OldSystem = mockupsPlugin.thing("system", {
	version: 1,
	make: { atLeast: editor },
	input: obj({ system: System }),
	state: {},
	methods: {},
	ticks: { read: { label: messages.message("tickRead"), gives: [], atLeast: viewer } },
});

export type OldSystemId = IdOf<typeof OldSystem>;
const OldSystemId = str<OldSystemId>();

const Styles = mockupsPlugin.table("styles", {
	version: 1,
	columns: { mockup: MockupId, system: str(), data: json(Style, { version: 1 }) },
	key: ["mockup"],
});

const Systems = mockupsPlugin.table("systems", {
	version: 1,
	columns: { system: OldSystemId, data: json(System, { version: 1 }) },
	key: ["system"],
});

const Of = obj({ mockup: MockupId });

export const CheckStore = mockupsPlugin.local("styles", {
	version: 1,
	params: {},
	members: {
		checks: queries(obj({ data: Check }), { of: Of }),
		check: method(obj({ mockup: MockupId, check: Check, picture: Picture })),
		picture: method(obj({ mockup: MockupId, screen: ScreenId }), Picture),
		drop: method(Of),
		oldStyles: method(obj({}), arr(obj({ mockup: MockupId, style: Style }))),
		oldSystem: method(obj({ system: OldSystemId }), union([System, nul()])),
		forgetStyle: method(Of),
		forgetSystem: method(obj({ system: OldSystemId })),
	},
});

export function serveChecks(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(CheckStore, (_params, self) => {
		const checks = self.table(Checks);
		const styles = self.table(Styles);
		const systems = self.table(Systems);

		return {
			checks: self.queries(
				checks,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => query(Checks).where((row) => eq(row.mockup, mockup)) },
			),
			check: async ({ mockup, check, picture }, ctx) =>
				self.tx((tx) => {
					tx.put(checks, { mockup, screen: check.screen, data: check, picture });

					return null;
				}, ctx),
			picture: async ({ mockup, screen }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(checks, { mockup, screen });

					if (row === undefined) {
						throw invalid("args", `"${screen}" wasn't compared with a built page yet.`);
					}

					return row.picture;
				}, ctx),
			drop: async ({ mockup }, ctx) =>
				self.tx((tx) => {
					tx.deleteWhere(checks, (row) => eq(row.mockup, mockup));

					return null;
				}, ctx),
			oldStyles: async (_args, ctx) =>
				self.tx(
					async (tx) =>
						(await tx.page(styles, query(Styles), ROWS_MAX)).items.map(({ mockup, data }) => ({
							mockup,
							style: data,
						})),
					ctx,
				),
			oldSystem: async ({ system }, ctx) =>
				self.tx(async (tx) => (await tx.get(systems, { system }))?.data ?? null, ctx),
			forgetStyle: async ({ mockup }, ctx) =>
				self.tx((tx) => {
					tx.delete(styles, { mockup });

					return null;
				}, ctx),
			forgetSystem: async ({ system }, ctx) =>
				self.tx((tx) => {
					tx.delete(systems, { system });

					return null;
				}, ctx),
		};
	});
}
