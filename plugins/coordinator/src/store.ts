// What the server keeps of each thread.
import {
	bool,
	eq,
	type FacetHost,
	int,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	queries,
	query,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { DeskId } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";

const columns = {
	session: SessionId,
	desk: DeskId,
	/** The desk's own session, which the reports go to. */
	coordinator: SessionId,
	task: str(),
	repo: str(),
	branch: str(),
	folder: str(),
	started: bool(),
	/** The agent's call that started it, `""` for a session a person let report: a call made again finds its thread. */
	call: str(),
	/** The last entry of its conversation that was reported. */
	seen: int(),
	/** When it was last touched as far as its reports go, so a restart needn't start every thread's worker to look. */
	heardAt: int(),
	/** Whether it waits for a person's answer, as of its last report. */
	asking: bool(),
	/** When it was last given work that it hasn't reported on; 0 for none. */
	givenAt: int(),
};

const Row = obj(columns);

export type ThreadRow = Static<typeof Row>;

const Threads = coordinatorPlugin.table("threads", { version: 1, columns, key: ["session"] });

export const Store = coordinatorPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		threads: queries(Row, { all: obj({}), of: obj({ desk: DeskId }) }),
		thread: method(obj({ session: SessionId }), union([Row, nul()])),
		put: method(Row),
		given: method(obj({ session: SessionId, givenAt: int() })),
		reported: method(obj({ session: SessionId, seen: int(), heardAt: int(), asking: bool() })),
		forget: method(obj({ session: SessionId })),
		clear: method(obj({ desk: DeskId })),
	},
});

/** Serves the store. */
export function serveStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const threads = self.table(Threads);

		return {
			threads: self.queries(
				threads,
				{
					map: (row) => ({ ...row }),
					reads: [
						"session",
						"desk",
						"coordinator",
						"task",
						"repo",
						"branch",
						"folder",
						"started",
						"call",
						"seen",
						"heardAt",
						"asking",
						"givenAt",
					],
				},
				{
					all: (_args: object) => query(Threads),
					of: ({ desk }: { desk: DeskId }) => query(Threads).where((row) => eq(row.desk, desk)),
				},
			),
			thread: async (key, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(threads, key);

					return row === undefined ? null : { ...row };
				}, ctx),
			put: async (row, ctx) =>
				self.tx((tx) => {
					tx.put(threads, row);

					return null;
				}, ctx),
			given: async ({ session, givenAt }, ctx) =>
				self.tx((tx) => {
					tx.update(threads, { session }, { givenAt });

					return null;
				}, ctx),
			reported: async ({ session, ...heard }, ctx) =>
				self.tx((tx) => {
					tx.update(threads, { session }, { ...heard, givenAt: 0 });

					return null;
				}, ctx),
			forget: async (key, ctx) =>
				self.tx((tx) => {
					tx.delete(threads, key);

					return null;
				}, ctx),
			clear: async ({ desk }, ctx) =>
				self.tx((tx) => {
					tx.deleteWhere(threads, (row) => eq(row.desk, desk));

					return null;
				}, ctx),
		};
	});
}
