// What is said about every artifact, one row for each comment, so that two people's changes never undo each other. Each
// write is one transaction. It checks no caller: `Talk` does.
import {
	arr,
	bool,
	type Context,
	EpochMs,
	epochNow,
	eq,
	evolveTable,
	type FacetHost,
	forbidden,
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
	type Said,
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

const CommentV1 = obj({
	id: RowId,
	on: RowId,
	part: Part,
	spot: Spot,
	said: arr(obj({ by: Author, text: Words, at: EpochMs }), { min: 1, max: THREAD_MAX }),
	resolved: bool(),
	heard: bool(),
});

const CommentsV1 = artifactsPlugin.table("comments", {
	version: 1,
	columns: { artifact: Artifact, id: str(), data: json(CommentV1, { version: 1 }) },
	key: ["artifact", "id"],
});

const Comments = evolveTable(CommentsV1, (table) =>
	table.json("data", json(Comment, { version: 2, migrate: (old) => old as Comment })),
);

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
		/** Only what `by` said. */
		change: method(obj({ ...Row, at: EpochMs, by: str(), text: Words })),
		/** With `by`, only what they said. */
		remove: method(obj({ ...Row, at: EpochMs, by: opt(str()) }), Closed),
		send: method(obj({ artifact: Artifact, comments: arr(RowId) }), arr(Sent)),
		/** Without `on`, all of them. */
		drop: method(obj({ artifact: Artifact, on: opt(arr(RowId)) }), Closed),
		adopt: method(obj({ artifact: Artifact, comments: arr(Comment) })),
	},
});

const tablesOf = (self: Pick<StoreSelf<PiRoamPrincipal>, "table">) => ({
	comments: self.table(Comments),
	asks: self.table(Asks),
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

					const last = comment.said.at(-1)?.at ?? 0;
					const said = [...comment.said, { by, text, at: Math.max(epochNow(), last + 1) as EpochMs }];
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
			change: async ({ artifact, comment: id, at, by, text }, ctx) =>
				write(async (tx) => {
					const comment = await commentIn(tx, rows, artifact, id);
					const own = saidAt(comment, at, by);
					const said = comment.said.map((each) => (each === own ? { ...own, text, edited: epochNow() } : each));
					tx.update(rows.comments, { artifact, id }, { data: { ...comment, said, heard: false } });
				}, ctx),
			remove: async ({ artifact, comment: id, at, by }, ctx) =>
				self.tx(async (tx) => {
					const comment = await commentIn(tx, rows, artifact, id);
					const gone = saidAt(comment, at, by);

					if (gone === comment.said[0]) {
						if (by !== undefined && comment.said.some((each) => each.by.key !== by)) {
							throw forbidden("Others replied to this comment. Resolve it instead.");
						}

						tx.delete(rows.comments, { artifact, id });

						return closeAsks(tx, rows, artifact, (ask) => ask.comment === id);
					}

					const said = comment.said.filter((each) => each !== gone);
					const heard = comment.heard || isAnswered(said);
					tx.update(rows.comments, { artifact, id }, { data: { ...comment, said, heard } });

					const isAskedIn = (name: string) => (each: Said) => each.text.includes(`@${name}`);

					return closeAsks(
						tx,
						rows,
						artifact,
						({ comment: on, name }) => on === id && isAskedIn(name)(gone) && !said.some(isAskedIn(name)),
					);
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
			drop: async ({ artifact, on }, ctx) =>
				self.tx(async (tx) => {
					const gone = new Set<string>();

					for (const comment of await allComments(tx, rows, artifact)) {
						if (on?.includes(comment.on) ?? true) {
							gone.add(comment.id);
							tx.delete(rows.comments, { artifact, id: comment.id });
						}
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

/** What was said at `at`; with `by`, only by them. */
function saidAt({ said }: Comment, at: EpochMs, by: string | undefined): Said {
	const found = said.find((each) => each.at === at);

	if (found === undefined) {
		throw invalid("args", "This was removed meanwhile.");
	}

	if (by !== undefined && found.by.key !== by) {
		throw forbidden("Only who wrote this may do that.");
	}

	return found;
}

/** Whether the agent spoke last, and nobody changed their words since. */
function isAnswered(said: readonly Said[]): boolean {
	const last = said.at(-1);

	return last?.by.agent === true && said.every(({ edited = 0 }) => edited < last.at);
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
