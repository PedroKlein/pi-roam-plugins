// Design systems, the look each mockup draws with, and how built pages compared with it. A mockup keeps its look whole,
// so it stays as it is when its system is deleted or a starter changes; writing a system writes it to its mockups too.
import {
	type Context,
	eq,
	type FacetHost,
	invalid,
	json,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	str,
	type Tx,
} from "@earendil-works/pi-roam/v1";
import {
	Changes,
	Check,
	MockupId,
	Picture,
	ScreenId,
	Style,
	System,
	type SystemChanges,
	SystemId,
} from "../contract.ts";
import { mockupsPlugin } from "../plugin.ts";

const MOCKUPS_MAX = 1000;

const Systems = mockupsPlugin.table("systems", {
	version: 1,
	columns: { system: SystemId, data: json(System, { version: 1 }) },
	key: ["system"],
});

const Styles = mockupsPlugin.table("styles", {
	version: 1,
	columns: { mockup: MockupId, system: str(), data: json(Style, { version: 1 }) },
	key: ["mockup"],
});

const Checks = mockupsPlugin.table("checks", {
	version: 1,
	columns: { mockup: MockupId, screen: str(), data: json(Check, { version: 1 }), picture: str() },
	key: ["mockup", "screen"],
});

const OfMockup = obj({ mockup: MockupId });
const OfSystem = obj({ system: SystemId });

/** The look of a mockup made before there were any, or that wants none. */
export const NO_STYLE: Style = { from: { kind: "none" }, name: "", look: null, tuned: [] };

export const StyleStore = mockupsPlugin.local("styles", {
	version: 1,
	params: {},
	members: {
		systems: queries(obj({ data: System }), { of: OfSystem }),
		styles: queries(obj({ data: Style }), { of: OfMockup }),
		checks: queries(obj({ data: Check }), { of: OfMockup }),
		makeSystem: method(obj({ system: SystemId, data: System })),
		writeSystem: method(obj({ system: SystemId, changes: Changes })),
		replaceSystem: method(obj({ system: SystemId, data: System })),
		dropSystem: method(OfSystem),
		system: method(OfSystem, System),
		style: method(OfMockup, Style),
		restyle: method(obj({ mockup: MockupId, style: Style })),
		check: method(obj({ mockup: MockupId, check: Check, picture: Picture })),
		picture: method(obj({ mockup: MockupId, screen: ScreenId }), Picture),
		drop: method(OfMockup),
	},
});

/** Serves every design system and every mockup's look. */
export function serveStyles(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(StyleStore, (_params, self) => {
		const systems = self.table(Systems);
		const styles = self.table(Styles);
		const checks = self.table(Checks);

		const write = async (change: (tx: Tx) => void | Promise<void>, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				await change(tx);

				return null;
			}, ctx);

		const systemIn = async (tx: Tx, system: SystemId): Promise<System> => {
			const row = await tx.get(systems, { system });

			if (row === undefined) {
				throw invalid("args", "This design system isn't there any more.");
			}

			return row.data;
		};

		const putSystem = async (tx: Tx, system: SystemId, data: System): Promise<void> => {
			tx.update(systems, { system }, { data });
			const drawn = query(Styles).where((row) => eq(row.system, system));

			for (const { mockup, data: style } of (await tx.page(styles, drawn, MOCKUPS_MAX)).items) {
				tx.update(styles, { mockup }, { data: { ...style, look: data } });
			}
		};

		return {
			systems: self.queries(
				systems,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ system }: { system: SystemId }) => query(Systems).where((row) => eq(row.system, system)) },
			),
			styles: self.queries(
				styles,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => query(Styles).where((row) => eq(row.mockup, mockup)) },
			),
			checks: self.queries(
				checks,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ mockup }: { mockup: MockupId }) => query(Checks).where((row) => eq(row.mockup, mockup)) },
			),
			makeSystem: async ({ system, data }, ctx) =>
				write((tx) => {
					tx.put(systems, { system, data });
				}, ctx),
			writeSystem: async ({ system, changes }, ctx) =>
				write(async (tx) => {
					await putSystem(tx, system, changed(await systemIn(tx, system), changes));
				}, ctx),
			replaceSystem: async ({ system, data }, ctx) => write(async (tx) => putSystem(tx, system, data), ctx),
			dropSystem: async ({ system }, ctx) =>
				write((tx) => {
					tx.delete(systems, { system });
				}, ctx),
			system: async ({ system }, ctx) => self.tx(async (tx) => systemIn(tx, system), ctx),
			style: async ({ mockup }, ctx) =>
				self.tx(async (tx) => (await tx.get(styles, { mockup }))?.data ?? NO_STYLE, ctx),
			restyle: async ({ mockup, style }, ctx) =>
				write((tx) => {
					const system = style.from.kind === "system" ? style.from.system : "";
					tx.put(styles, { mockup, system, data: style });
				}, ctx),
			check: async ({ mockup, check, picture }, ctx) =>
				write((tx) => {
					tx.put(checks, { mockup, screen: check.screen, data: check, picture });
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
				write((tx) => {
					tx.delete(styles, { mockup });
					tx.deleteWhere(checks, (row) => eq(row.mockup, mockup));
				}, ctx),
		};
	});
}

function changed(
	system: System,
	{ remove = [], tokens = [], parts = [], screens = [], ...rest }: SystemChanges,
): System {
	const gone = new Set(remove);

	return {
		...system,
		...rest,
		tokens: merged(system.tokens, tokens, ({ name }) => name, gone),
		parts: merged(system.parts, parts, ({ name }) => name, gone),
		screens: merged(system.screens, screens, ({ title }) => title, gone),
	};
}

function merged<T>(
	old: readonly T[],
	added: readonly T[],
	nameOf: (each: T) => string,
	gone: ReadonlySet<string>,
): T[] {
	const byName = new Map([...old, ...added].map((each) => [nameOf(each), each]));

	return [...byName].filter(([name]) => !gone.has(name)).map(([, each]) => each);
}
