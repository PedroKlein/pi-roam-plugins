// What is kept about each repo on the server: who uses it, what was left there and why, and how reviews work there.
import {
	arr,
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
import { FindingId, Left, Memory, RepoName, Rules, UsedBy } from "../contract.ts";
import { findingsPlugin } from "../plugin.ts";

const LEFT_MAX = 500;

export const EMPTY: Memory = { who: "", fixed: 0, left: [], rules: { proof: true, hold: true, ask: true } };

const Rows = findingsPlugin.table("repos", {
	version: 1,
	columns: { repo: str(), memory: json(Memory, { version: 1 }) },
	key: ["repo"],
});

const Of = { repo: RepoName };
const Ids = arr(FindingId);

/** What is kept about every repo. It checks no caller. */
export const Memories = findingsPlugin.local("memories", {
	version: 1,
	params: {},
	members: {
		rows: queries(obj({ memory: Memory }), { of: obj(Of) }),
		who: method(obj({ ...Of, who: UsedBy })),
		rules: method(obj({ ...Of, rules: Rules })),
		/** Keeps what was left, instead of what it had by the same ids. */
		leave: method(obj({ ...Of, left: arr(Left) })),
		/** Forgets that these were left. */
		drop: method(obj({ ...Of, ids: Ids })),
		changed: method(obj({ ...Of, ids: Ids })),
		countFixed: method(obj(Of)),
	},
});

export function serveMemories(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Memories, (_params, self) => {
		const rows = self.table(Rows);

		const change = async (
			repo: string,
			write: (memory: Memory) => Memory,
			ctx: Parameters<typeof self.tx>[1],
		): Promise<null> =>
			self.tx(async (tx) => {
				const memory = (await tx.get(rows, { repo }))?.memory ?? EMPTY;
				tx.put(rows, { repo, memory: write(memory) });

				return null;
			}, ctx);

		const without = (left: readonly Left[], ids: readonly string[]): Left[] =>
			left.filter(({ id }) => !ids.includes(id));

		return {
			rows: self.queries(
				rows,
				{ map: ({ memory }) => ({ memory }) },
				{ of: ({ repo }) => query(Rows).where((row) => eq(row.repo, repo)) },
			),
			who: async ({ repo, who }, ctx) => change(repo, (memory) => ({ ...memory, who }), ctx),
			rules: async ({ repo, rules }, ctx) => change(repo, (memory) => ({ ...memory, rules }), ctx),
			leave: async ({ repo, left }, ctx) => {
				const ids = left.map(({ id }) => id);

				return change(
					repo,
					(memory) => ({ ...memory, left: [...without(memory.left, ids), ...left].slice(-LEFT_MAX) }),
					ctx,
				);
			},
			drop: async ({ repo, ids }, ctx) =>
				change(repo, (memory) => ({ ...memory, left: without(memory.left, ids) }), ctx),
			changed: async ({ repo, ids }, ctx) =>
				change(
					repo,
					(memory) => ({
						...memory,
						left: memory.left.map((each) => (ids.includes(each.id) ? { ...each, changed: true } : each)),
					}),
					ctx,
				),
			countFixed: async ({ repo }, ctx) => change(repo, (memory) => ({ ...memory, fixed: memory.fixed + 1 }), ctx),
		};
	});
}
