// The plugin on a session's worker: the branches of its chat, live, and what a person does with them.
import { type Context, contribute, defineFacet, invalid, until } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId, conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	admitBySessionAccess,
	defineExtension,
	type EntryId,
	type EntryRecord,
	type ExecutionEnv,
	type Tx,
} from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins, type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Tree } from "./contract.ts";
import { treePlugin } from "./plugin.ts";
import { followBranches, HiddenDoc, NamesDoc, saidIn } from "./src/branches.ts";
import { appendCopies, pieceOf } from "./src/copying.ts";
import { entriesFrom, entryAfter, entryBefore, isMessage } from "./src/entries.ts";
import { find } from "./src/finding.ts";
import { movedEntry, summaryEntry } from "./src/notes.ts";
import { measure, partStart } from "./src/parts.ts";
import { DescribeBranch, describedIn, SummarizeBranch } from "./src/summary.ts";
import { addWorktree, inRepository, removeWorktree } from "./src/worktree.ts";

const OWN = { ownership: { kind: "ownerless" } } as const;

export default defineFacet((host) => {
	let arrived = "";

	contribute(host, treePlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({ name: treePlugin.id("agent"), tasks: [SummarizeBranch, DescribeBranch] }),
		]);
	});

	host.serve(
		Tree,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			self.retryOn(harness);

			const opened = async (context: Context): Promise<OpenHarness> => {
				const open = await until(harness, (now) => now !== undefined, context);

				if (open === undefined) {
					throw invalid("args", "tree: the session has ended");
				}

				await open.ready(context);

				return open;
			};

			const branches = self.follow(harness, async (open: OpenHarness, observer, context) =>
				followBranches(open.durable, observer, context),
			);

			return {
				branches: () => branches,
				before: async ({ conversation, turn }, ctx) =>
					(await opened(ctx)).durable.commit(async (tx) => {
						const from = conversationId(conversation);
						const said = saidIn(await messageAt(tx, turn));
						const at = await entryBefore(tx, from, turn);

						const { id } =
							at === undefined ? await tx.createConversation(OWN) : await tx.forkConversation(from, at, OWN);

						return { conversation: conversationKey(id), said };
					}, ctx),
				after: async ({ conversation, turn }, ctx) =>
					(await opened(ctx)).durable.commit(async (tx) => {
						const from = conversationId(conversation);
						await messageAt(tx, turn);
						const { id } = await tx.forkConversation(from, await entryAfter(tx, from, turn), OWN);

						return { conversation: conversationKey(id) };
					}, ctx),
				rename: async ({ conversation, name }, ctx) =>
					(await opened(ctx)).durable.commit(async (tx) => {
						const { names } = await tx.doc(NamesDoc);

						if (name.trim() === "") {
							Reflect.deleteProperty(names, conversation);
						} else {
							names[conversation] = name.trim();
						}

						return null;
					}, ctx),
				hide: async ({ conversation, hidden: hides }, ctx) =>
					(await opened(ctx)).durable.commit(async (tx) => {
						const { hidden } = await tx.doc(HiddenDoc);

						if (hides) {
							hidden[conversation] = Date.now();
						} else {
							Reflect.deleteProperty(hidden, conversation);
						}

						return null;
					}, ctx),
				find: async ({ words }, ctx) => (await opened(ctx)).durable.commit(async (tx) => find(tx, words), ctx),
				measure: async ({ conversation, others }, ctx) =>
					(await opened(ctx)).durable.commit(async (tx) => measure(tx, conversation, others), ctx),
				describe: async ({ conversation, others }, ctx) => {
					const { text, model, cost } = await write(
						(await opened(ctx)).durable,
						DescribeBranch,
						conversation,
						others,
						ctx,
					);

					return { ...describedIn(text), model, cost };
				},
				summarize: async ({ left, to }, ctx) => {
					await summarize((await opened(ctx)).durable, left, to, ctx);

					return null;
				},
				copy: async ({ conversation, turn, start }, ctx) =>
					(await opened(ctx)).durable.commit(async (tx) => {
						const from = conversationId(conversation);
						await messageAt(tx, turn);
						const last = await entryAfter(tx, from, turn);
						const entries: EntryRecord[] = [];

						for await (const entry of entriesFrom(tx, from)) {
							if (entry.id > last) {
								break;
							}

							entries.push(entry);
						}

						return pieceOf(entries, start);
					}, ctx),
				fill: async ({ start, text, last, worktree }, ctx) => {
					if (start === 0) {
						arrived = "";
					}

					if (start !== arrived.length) {
						throw invalid("args", "tree: a piece of the copied chat is missing");
					}

					arrived += text;

					if (!last) {
						return null;
					}

					// Cast: the pieces of `copy`'s answer, carried here by the page.
					const entries = JSON.parse(arrived) as EntryRecord[];
					arrived = "";
					const { durable } = await opened(ctx);
					const root = await durable.root(ctx);

					return durable.commit(async (tx) => {
						for await (const entry of entriesFrom(tx, root.id)) {
							if (isMessage(entry)) {
								throw invalid("args", "tree: the session has a chat already");
							}
						}

						await appendCopies(tx, root.id, entries);

						if (worktree !== undefined) {
							await tx.appendEntry(root.id, movedEntry(worktree, Date.now()));
						}

						return null;
					}, ctx);
				},
				inRepository: async ({ conversation }, ctx) => {
					const place = await placeOf(await opened(ctx), conversation, ctx);

					return place !== undefined && (await inRepository(place.env, place.location.folder, ctx));
				},
				addWorktree: async ({ conversation, name }, ctx) => {
					const place = await placeOf(await opened(ctx), conversation, ctx);

					if (place === undefined) {
						throw invalid("args", "tree: the branch works in no folder");
					}

					const made = await addWorktree(place.env, place.location.folder, name, ctx);

					if ("error" in made) {
						throw invalid("args", made.error);
					}

					return { ...place.location, folder: made.folder as typeof place.location.folder };
				},
				removeWorktree: async ({ conversation, folder }, ctx) => {
					const place = await placeOf(await opened(ctx), conversation, ctx);

					const error =
						place === undefined
							? "tree: the branch works in no folder"
							: await removeWorktree(place.env, place.location.folder, folder, ctx);

					if (error !== undefined) {
						throw invalid("args", error);
					}

					return null;
				},
			};
		},
		{ admit: admitBySessionAccess(Tree) },
	);
});

type Durable = OpenHarness["durable"];

async function messageAt(tx: Tx, turn: EntryId): Promise<EntryRecord> {
	const entry = await tx.entry(turn);

	if (entry === undefined || !isMessage(entry)) {
		throw invalid("args", `tree: no message ${String(turn)} in this session`);
	}

	return entry;
}

async function placeOf(open: OpenHarness, conversation: ConversationKey, context: Context) {
	const location = await open.location(conversation, context);
	const env: ExecutionEnv | undefined = location === undefined ? undefined : await open.env(location, context);

	return location === undefined || env === undefined ? undefined : { location, env };
}

async function summarize(
	durable: Durable,
	left: ConversationKey,
	to: ConversationKey,
	context: Context,
): Promise<void> {
	const target = await durable.conversation(conversationId(to), context);

	if (target === undefined) {
		throw invalid("args", `tree: no conversation ${to} here`);
	}

	const { text } = await write(durable, SummarizeBranch, left, [to], context);
	await target.submit({ type: "write", entry: summaryEntry(text, Date.now()) }, context);
}

/** Has the model of `conversation` write about its part beyond `others`, as `task` says. */
async function write(
	durable: Durable,
	task: typeof SummarizeBranch,
	conversation: ConversationKey,
	others: readonly ConversationKey[],
	context: Context,
) {
	const handle = await durable.commit(async (tx) => {
		const since = await partStart(tx, conversation, others);

		if (since === undefined) {
			throw invalid("args", "tree: the branch adds no message to the others");
		}

		return tx.createTask(
			task,
			{ since },
			{ ownership: { kind: "conversation" }, conversationId: conversationId(conversation), background: true },
		);
	}, context);

	const { outcome } = (await durable.waitForTask(handle, context)).state;

	if (outcome.status !== "completed" || outcome.result.text === "") {
		throw invalid("args", "tree: the model wrote nothing");
	}

	return outcome.result;
}
