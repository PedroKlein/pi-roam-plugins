// Design systems, and the look each artifact draws with. An artifact keeps its look whole, so it stays as it is when its
// system is deleted or a starter changes; writing a system writes it to its artifacts too.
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
	type ThingId,
	type Tx,
} from "@earendil-works/pi-roam/v1";
import { Changes, type SystemChanges, SystemId } from "../contract.ts";
import { Style, System } from "../share/looks.ts";
import { artifactsPlugin } from "../share/plugin.ts";

const ARTIFACTS_MAX = 1000;

const Artifact = str<ThingId>();

const Systems = artifactsPlugin.table("systems", {
	version: 1,
	columns: { system: SystemId, data: json(System, { version: 1 }) },
	key: ["system"],
});

const Styles = artifactsPlugin.table("styles", {
	version: 1,
	columns: { artifact: Artifact, system: str(), data: json(Style, { version: 1 }) },
	key: ["artifact"],
});

const OfArtifact = obj({ artifact: Artifact });
const OfSystem = obj({ system: SystemId });

/** The look of an artifact that has none. */
export const NO_STYLE: Style = { from: { kind: "none" }, name: "", look: null, tuned: [] };

export const StyleStore = artifactsPlugin.local("styles", {
	version: 1,
	params: {},
	members: {
		systems: queries(obj({ data: System }), { of: OfSystem }),
		styles: queries(obj({ data: Style }), { of: OfArtifact }),
		makeSystem: method(obj({ system: SystemId, data: System })),
		writeSystem: method(obj({ system: SystemId, changes: Changes })),
		replaceSystem: method(obj({ system: SystemId, data: System })),
		dropSystem: method(OfSystem),
		system: method(OfSystem, System),
		style: method(OfArtifact, Style),
		restyle: method(obj({ artifact: Artifact, style: Style })),
		drop: method(OfArtifact),
	},
});

/** Serves every design system and every artifact's look. */
export function serveStyles(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(StyleStore, (_params, self) => {
		const systems = self.table(Systems);
		const styles = self.table(Styles);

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

			for (const { artifact, data: style } of (await tx.page(styles, drawn, ARTIFACTS_MAX)).items) {
				tx.update(styles, { artifact }, { data: { ...style, look: data } });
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
				{ of: ({ artifact }: { artifact: ThingId }) => query(Styles).where((row) => eq(row.artifact, artifact)) },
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
			style: async ({ artifact }, ctx) =>
				self.tx(async (tx) => (await tx.get(styles, { artifact }))?.data ?? NO_STYLE, ctx),
			restyle: async ({ artifact, style }, ctx) =>
				write((tx) => {
					const system = style.from.kind === "system" ? style.from.system : "";
					tx.put(styles, { artifact, system, data: style });
				}, ctx),
			drop: async ({ artifact }, ctx) =>
				write((tx) => {
					tx.delete(styles, { artifact });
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
