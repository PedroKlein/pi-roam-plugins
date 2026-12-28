// The messages coordinators sent each other: each may be answered once.
import {
	bool,
	type FacetHost,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { coordinatorPlugin } from "../plugin.ts";

const columns = {
	/** The request that let it leave. */
	id: str(),
	from: SessionId,
	to: SessionId,
	text: str(),
	answered: bool(),
};

const Row = obj(columns);

export type LetterRow = Static<typeof Row>;

const Sent = coordinatorPlugin.table("letters", { version: 1, columns, key: ["id"] });

export const Letters = coordinatorPlugin.local("letters", {
	version: 1,
	params: {},
	members: {
		letter: method(obj({ id: str() }), union([Row, nul()])),
		put: method(Row),
	},
});

export function serveLetters(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Letters, (_params, self) => {
		const letters = self.table(Sent);

		return {
			letter: async (key, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(letters, key);

					return row === undefined ? null : { ...row };
				}, ctx),
			put: async (row, ctx) =>
				self.tx((tx) => {
					tx.put(letters, row);

					return null;
				}, ctx),
		};
	});
}
