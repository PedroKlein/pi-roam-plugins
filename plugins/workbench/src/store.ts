// What the last run of each kind found out, with its pictures. A new run takes the place of the old one.
import {
	and,
	arr,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	json,
	method,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	str,
} from "@earendil-works/pi-roam/v1";
import { Runs, What } from "../contract.ts";
import { workbenchPlugin } from "../plugin.ts";

const Results = workbenchPlugin.table("results", {
	version: 1,
	columns: { bench: str(), what: str(), at: EpochMs, result: json(Runs, { version: 1 }) },
	key: ["bench", "what"],
});

const Pictures = workbenchPlugin.table("pictures", {
	version: 1,
	columns: { bench: str(), id: str(), what: str(), image: str() },
	key: ["bench", "id"],
});

const Of = { bench: str() };

/** It checks no caller. */
export const Store = workbenchPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ result: Runs }), { of: obj(Of) }),
		/** A picture as base64, empty when it is gone. */
		picture: method(obj({ ...Of, id: str() }), str()),
		keep: method(
			obj({ ...Of, what: What, at: EpochMs, result: Runs, pictures: arr(obj({ id: str(), image: str() })) }),
		),
		/** Writes a try's result again, with how it compares with its mockup. */
		compare: method(obj({ ...Of, result: Runs })),
		drop: method(obj(Of)),
	},
});

export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const results = self.table(Results);
		const pictures = self.table(Pictures);

		return {
			rows: self.queries(
				results,
				{ map: ({ result }) => ({ result }) },
				{ of: ({ bench }) => query(Results).where((row) => eq(row.bench, bench)) },
			),
			picture: async ({ bench, id }, ctx) =>
				self.tx(async (tx) => (await tx.get(pictures, { bench, id }))?.image ?? "", ctx),
			keep: async ({ bench, what, at, result, pictures: taken }, ctx) =>
				self.tx((tx) => {
					tx.put(results, { bench, what, at, result });
					tx.deleteWhere(pictures, (row) => and(eq(row.bench, bench), eq(row.what, what)));

					for (const { id, image } of taken) {
						tx.put(pictures, { bench, what, id, image });
					}

					return null;
				}, ctx),
			compare: async ({ bench, result }, ctx) =>
				self.tx((tx) => {
					tx.put(results, { bench, what: "try", at: epochNow(), result });

					return null;
				}, ctx),
			drop: async ({ bench }, ctx) =>
				self.tx((tx) => {
					tx.deleteWhere(results, (row) => eq(row.bench, bench));
					tx.deleteWhere(pictures, (row) => eq(row.bench, bench));

					return null;
				}, ctx),
		};
	});
}
