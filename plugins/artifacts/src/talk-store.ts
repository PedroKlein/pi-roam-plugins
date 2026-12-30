// What is said about every artifact, one row for each comment, so that two people's changes never undo each other. Each
// write is one transaction. It checks no caller: `Talk` does.
import {
	arr,
	bool,
	type Context,
	epochNow,
	eq,
	type FacetHost,
	int,
	invalid,
	json,
	method,
	obj,
	opt,
	PersonId,
	type PiRoamPrincipal,
	queries,
	query,
	type RequestId,
	type StoreSelf,
	str,
	type ThingId,
	type Tx,
} from "@earendil-works/pi-roam/v1";
import {
	Ask,
	Author,
	COMMENTS_MAX,
	Comment,
	Part,
	RowId,
	Sent,
	Spot,
	THREAD_MAX,
	Thread,
	Words,
} from "../share/contract.ts";
import { artifactsPlugin } from "../share/plugin.ts";
import { sentOf, threadOf } from "./threads.ts";

const ASKS_MAX = 1000;
const Artifact = str<ThingId>();
const Of = obj({ artifact: Artifact });

const Comments = artifactsPlugin.table("comments", {
	version: 1,
	columns: { artifact: Artifact, id: str(), data: json(Comment, { version: 1 }) },
	key: ["artifact", "id"],
});

const Asks = artifactsPlugin.table("asks", {
	version: 1,
	columns: {
		artifact: Artifact,
		comment: str(),
		person: PersonId,
		name: str(),
		key: str(),
		request: str<RequestId>(),
	},
	key: ["artifact", "comment", "person"],
});

const HeardComments = arr(obj({ id: RowId, on: RowId, part: Part, spot: Spot }));

/** What the run an agent is in heard first. */
const Runs = artifactsPlugin.table("runs", {
	version: 1,
	columns: { artifact: Artifact, run: str(), heard: json(HeardComments, { version: 1 }) },
	key: ["artifact"],
});

/** The questions a change made needless. */
const Closed = arr(str<RequestId>());

const Row = { artifact: Artifact, comment: RowId };

export const TalkStore = artifactsPlugin.local("talk-store", {
	version: 1,
	params: {},
	members: {
		comments: queries(obj({ data: Comment }), { of: Of }),
		asks: queries(obj({ comment: str(), ask: Ask }), { of: Of }),
		thread: method(obj({ ...Row, last: int(), before: opt(int()) }), Thread),
		comment: method(
			obj({
				artifact: Artifact,
				id: RowId,
				on: RowId,
				part: Part,
				spot: Spot,
				text: Words,
				by: Author,
				asks: arr(Ask),
			}),
		),
		reply: method(obj({ ...Row, text: Words, by: Author, asks: arr(Ask) }), Closed),
		stopWaiting: method(obj({ ...Row, request: opt(str<RequestId>()) }), Closed),
		resolve: method(obj({ ...Row, resolved: bool() }), Closed),
		send: method(obj({ artifact: Artifact, comments: arr(RowId) }), arr(Sent)),
		hear: method(obj({ artifact: Artifact, run: str() }), HeardComments),
		/** Without `on`, all of them. */
		drop: method(obj({ artifact: Artifact, on: opt(arr(RowId)) }), Closed),
		adopt: method(obj({ artifact: Artifact, comments: arr(Comment) })),
	},
});

const tablesOf = (self: Pick<StoreSelf<PiRoamPrincipal>, "table">) => ({
	comments: self.table(Comments),
	asks: self.table(Asks),
	runs: self.table(Runs),
});

type Rows = ReturnType<typeof tablesOf>;

export function serveTalkStore(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(TalkStore, (_params, self) => {
		const rows = tablesOf(self);

		const write = async (change: (tx: Tx) => void | Promise<void>, ctx: Context): Promise<null> =>
			self.tx(async (tx) => {
				await change(tx);

				return null;
			}, ctx);

		return {
			comments: self.queries(
				rows.comments,
				{ map: ({ data }) => ({ data }), reads: ["data"] },
				{ of: ({ artifact }: { artifact: ThingId }) => commentsOf(artifact) },
			),
			asks: self.queries(
				rows.asks,
				{
					map: ({ comment, person, name, key, request }) => ({ comment, ask: { person, name, key, request } }),
					reads: ["comment", "person", "name", "key", "request"],
				},
				{ of: ({ artifact }: { artifact: ThingId }) => asksOf(artifact) },
			),
			thread: async ({ artifact, comment, last, before }, ctx) =>
				self.tx(async (tx) => threadOf(await commentIn(tx, rows, artifact, comment), last, before), ctx),
			comment: async ({ artifact, id, text, by, asks, ...about }, ctx) =>
				write(async (tx) => {
					if ((await tx.get(rows.comments, { artifact, id })) !== undefined) {
						return;
					}

					if ((await allComments(tx, rows, artifact)).length >= COMMENTS_MAX) {
						throw invalid("args", `At most ${String(COMMENTS_MAX)} comments fit here.`);
					}

					const said = [{ by, text, at: epochNow() }];

					tx.put(rows.comments, {
						artifact,
						id,
						data: { id, ...about, said, resolved: false, heard: by.agent },
					});

					putAsks(tx, rows, { artifact, comment: id }, asks);
				}, ctx),
			reply: async ({ artifact, comment: id, text, by, asks }, ctx) =>
				self.tx(async (tx) => {
					const comment = await commentIn(tx, rows, artifact, id);

					if (comment.said.length >= THREAD_MAX) {
						throw invalid(
							"args",
							`This thread is full: it holds ${String(THREAD_MAX)} messages. Resolve it and start a new comment.`,
						);
					}

					const said = [...comment.said, { by, text, at: epochNow() }];
					const heard = by.agent && comment.heard;
					tx.update(rows.comments, { artifact, id }, { data: { ...comment, said, resolved: false, heard } });

					const asked = new Set(asks.map(({ person }) => person));

					const closed = await closeAsks(
						tx,
						rows,
						artifact,
						(ask) => ask.comment === id && (ask.key === by.key || asked.has(ask.person)),
					);

					putAsks(tx, rows, { artifact, comment: id }, asks);

					return closed;
				}, ctx),
			stopWaiting: async ({ artifact, comment, request }, ctx) =>
				self.tx(
					async (tx) =>
						closeAsks(
							tx,
							rows,
							artifact,
							(ask) => ask.comment === comment && (request === undefined || ask.request === request),
						),
					ctx,
				),
			resolve: async ({ artifact, comment: id, resolved }, ctx) =>
				self.tx(async (tx) => {
					const comment = await commentIn(tx, rows, artifact, id);
					tx.update(rows.comments, { artifact, id }, { data: { ...comment, resolved } });

					return resolved ? closeAsks(tx, rows, artifact, (ask) => ask.comment === id) : [];
				}, ctx),
			send: async ({ artifact, comments }, ctx) =>
				self.tx(async (tx) => {
					const sent: Sent[] = [];

					for (const id of new Set(comments)) {
						const comment = (await tx.get(rows.comments, { artifact, id }))?.data;

						if (comment !== undefined && !comment.resolved && !comment.heard) {
							tx.update(rows.comments, { artifact, id }, { data: { ...comment, heard: true } });
							sent.push(sentOf(comment));
						}
					}

					return sent;
				}, ctx),
			hear: async ({ artifact, run }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(rows.runs, { artifact });

					if (row?.run === run) {
						return row.heard;
					}

					const heard = (await allComments(tx, rows, artifact))
						.filter((each) => each.heard && !each.resolved && each.said.at(-1)?.by.agent !== true)
						.map(({ id, on, part, spot }) => ({ id, on, part, spot }));

					tx.put(rows.runs, { artifact, run, heard });

					return heard;
				}, ctx),
			drop: async ({ artifact, on }, ctx) =>
				self.tx(async (tx) => {
					const gone = new Set<string>();

					for (const comment of await allComments(tx, rows, artifact)) {
						if (on?.includes(comment.on) ?? true) {
							gone.add(comment.id);
							tx.delete(rows.comments, { artifact, id: comment.id });
						}
					}

					if (on === undefined) {
						tx.delete(rows.runs, { artifact });
					}

					return closeAsks(tx, rows, artifact, ({ comment }) => gone.has(comment));
				}, ctx),
			adopt: async ({ artifact, comments }, ctx) =>
				write(async (tx) => {
					for (const data of comments) {
						if ((await tx.get(rows.comments, { artifact, id: data.id })) === undefined) {
							tx.put(rows.comments, { artifact, id: data.id, data });
						}
					}
				}, ctx),
		};
	});
}

function commentsOf(artifact: ThingId) {
	return query(Comments).where((row) => eq(row.artifact, artifact));
}

function asksOf(artifact: ThingId) {
	return query(Asks).where((row) => eq(row.artifact, artifact));
}

async function allComments(tx: Tx, rows: Rows, artifact: ThingId): Promise<Comment[]> {
	return (await tx.page(rows.comments, commentsOf(artifact), COMMENTS_MAX)).items.map(({ data }) => data);
}

async function commentIn(tx: Tx, rows: Rows, artifact: ThingId, id: string): Promise<Comment> {
	const row = await tx.get(rows.comments, { artifact, id });

	if (row === undefined) {
		throw invalid("args", `There is no comment "${id}" here.`);
	}

	return row.data;
}

function putAsks(
	tx: Tx,
	rows: Rows,
	on: { readonly artifact: ThingId; readonly comment: string },
	asks: readonly Ask[],
): void {
	for (const ask of asks) {
		tx.put(rows.asks, { ...on, ...ask });
	}
}

/** Stops waiting for some answers; the questions to take out of people's Inboxes. */
async function closeAsks(
	tx: Tx,
	rows: Rows,
	artifact: ThingId,
	isOver: (ask: Ask & { readonly comment: string }) => boolean,
): Promise<RequestId[]> {
	const over = (await tx.page(rows.asks, asksOf(artifact), ASKS_MAX)).items.filter(isOver);

	for (const { comment, person } of over) {
		tx.delete(rows.asks, { artifact, comment, person });
	}

	return over.map(({ request }) => request);
}
