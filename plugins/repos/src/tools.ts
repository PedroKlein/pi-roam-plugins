// The agents' tools: add and remove what a repo reads, search its code, and read and write the notes on it.
import { agentTool, arr, described, obj, opt, str, withTicks } from "@earendil-works/pi-roam/v1";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Found, Note, NoteText, PackageName, Read, ReadsKind, Reason, RepoText, Version } from "../contract.ts";
import type { Clones } from "./clones.ts";
import { type Held, readsAt, type WhereOf } from "./here.ts";
import { identityOf, sameRepo } from "./identity.ts";

type Rendering = Parameters<PromptSection["render"]>;
type ConversationId = Rendering[0]["conversationId"];
type Context = Rendering[1];

const named = (verb: string): string => agentTool(ReadsKind.name, verb);

export const READS_DESCRIPTION =
	"Read-only repos: code that the repo you work in depends on, kept on your machine to read, search and take notes on.";

export const READS_INSTRUCTIONS =
	"Add a repo when the answer is in the code of something this repo uses (a library, a framework, an API it calls). " +
	"It then shows in every session in this repo, so add what the repo needs for good; what only your current work " +
	"needs belongs to that work (a reference of your workstream, if you are in one). Give the version this repo uses, " +
	"from its package.json, lock file or go.mod. Never change these repos.";

const RepoArg = described(RepoText, "A repo URL or host/owner/repo.");
const ReaderArg = opt(described(RepoText, "The repo that reads it. Yours, if you leave it out."));

export function readsTools(things: readonly Held[], whereOf: WhereOf): readonly CodeModeTool[] {
	const readerOf = async (given: string | undefined, conversation: ConversationId, context: Context) => {
		if (given !== undefined) {
			return identityOf(given);
		}

		const { at, clones } = await whereOf(conversation, context);
		const by = clones?.by ?? (await readsAt(things, { at }, context)).by;

		return by === "" ? undefined : by;
	};

	const reader = async (given: string | undefined, conversation: ConversationId, context: Context) => {
		const by = await readerOf(given, conversation, context);

		if (by === undefined) {
			throw new Error("You don't work in a checkout of a repo now: say which repo reads it with `by`.");
		}

		return by;
	};

	/** The nearest thing in which `by` reads `repo`, else any repo does. */
	const holding = async (repo: string, by: string | undefined, conversation: ConversationId, context: Context) => {
		const target = identityOf(repo) ?? repo;
		const { at, clones } = await whereOf(conversation, context);
		const { file, reads } = await readsAt(things, { at, by }, context);

		const others = things
			.toReversed()
			.flatMap((held) => (withTicks(held.ref, "edit")?.reads.value ?? []).map((read) => ({ held, read })));

		const found = [...reads.map(({ held, listed }) => ({ held, read: listed.read })), ...others].find(({ read }) =>
			sameRepo(read.repo, target),
		);

		const ref = found === undefined ? undefined : withTicks(found.held.ref, "edit");

		if (found === undefined || ref === undefined) {
			throw new Error(file?.problem ?? `No repo here reads ${target}. Add it first.`);
		}

		return { ref, target, read: found.read, clones, at: at === undefined ? {} : { at } };
	};

	return [
		defineTool({
			name: named("add"),
			description:
				"Adds a repo to what your repo reads: gets it onto this machine at `version` and tells every session in your " +
				"repo about it. Again with another version or reason replaces it. Answers its folder, and the `file` your " +
				"repo keeps the list in when it was written there.",
			parameters: obj({
				repo: RepoArg,
				version: opt(described(Version, "A tag (1.2.0 finds v1.2.0) or commit. Without it, the default branch.")),
				reason: described(Reason, "One line: what it is to your repo and when to read it."),
				package: opt(
					described(
						PackageName,
						"Its name in your package.json, if that isn't the name in the repo's own package.json.",
					),
				),
				by: ReaderArg,
			}),
			structuredOutputSchema: obj({ read: Read, path: str(), file: opt(str()) }),
			subject: ({ repo }, outcome) => {
				const read = (outcome?.structuredOutput as { read?: Read } | undefined)?.read;

				return read === undefined ? { repo } : { ...read };
			},
			execute: async ({ repo, version, reason, package: name, by }, { conversationId }, context) => {
				const held = things.toReversed().flatMap(({ ref }) => withTicks(ref, "get") ?? [])[0];

				if (held === undefined) {
					throw new Error("You may not add repos here.");
				}

				const from = await reader(by, conversationId, context);
				const { at, clones } = await whereOf(conversationId, context);

				if (clones !== undefined) {
					const target = identityOf(repo);

					if (target === undefined) {
						throw new Error(`Not a repo URL or host/owner/repo: ${repo}`);
					}

					const got = await clones.get({ repo: target, ...(version !== undefined && { version }) }, context);
					const packageName = name ?? (await clones.packageName(got.path, context));

					const read = {
						by: from,
						repo: target,
						...(got.version !== undefined && { version: got.version }),
						reason,
						...(packageName !== undefined && { package: packageName }),
					};

					await chord(async (ctx) => held.record(read, ctx), context);

					return answered({ read, path: got.path });
				}

				return answered(
					await chord(
						async (ctx) =>
							held.add(
								{
									by: from,
									...(at !== undefined && { at }),
									repo,
									reason,
									...(version !== undefined && { version }),
									...(name !== undefined && { package: name }),
								},
								ctx,
							),
						context,
					),
				);
			},
		}),
		defineTool({
			name: named("remove"),
			description:
				"Takes a repo off what your repo reads. Its folder stays. So do its notes, unless your repo keeps the list in " +
				"a file: they go with the entry. Answers `{}`.",
			parameters: obj({ repo: RepoArg, by: ReaderArg }),
			structuredOutputSchema: obj({}),
			execute: async ({ repo, by }, { conversationId }, context) => {
				const from = await reader(by, conversationId, context);
				const { ref, target, at } = await holding(repo, from, conversationId, context);
				await chord(async (ctx) => ref.remove({ by: from, repo: target, ...at }, ctx), context);

				return answered({});
			},
		}),
		defineTool({
			name: named("search"),
			description:
				"Searches the code of a repo that is read, at the version your repo reads it. Answers up to 60 lines as " +
				"`file:line:text` and the `path` they are in, to read more with your own tools.",
			parameters: obj({
				repo: RepoArg,
				text: described(
					str({ min: 1, max: 300 }),
					"What to find: an extended regular expression, as `git grep -E` takes.",
				),
				by: ReaderArg,
			}),
			structuredOutputSchema: obj({ path: str(), lines: arr(str()) }),
			subject: ({ repo, text }) => ({ repo, text }),
			replay: "safe",
			execute: async ({ repo, text, by }, { conversationId }, context) => {
				const from = await readerOf(by, conversationId, context);
				const { ref, target, read, clones, at } = await holding(repo, from, conversationId, context);

				const { path, lines, more } =
					clones === undefined
						? await chord(
								async (ctx) =>
									ref.search({ repo: target, text, ...at, ...(from !== undefined && { by: from }) }, ctx),
								context,
							)
						: await searchIn(clones, read, text, context);

				return answered({ path, lines: more ? [...lines, "(more lines match: narrow the search)"] : [...lines] });
			},
		}),
		defineTool({
			name: named("notes"),
			description: "The notes earlier sessions left on a repo that is read, each with its id, day and version.",
			parameters: obj({ repo: RepoArg }),
			structuredOutputSchema: obj({ notes: arr(Note) }),
			replay: "safe",
			execute: async ({ repo }, { conversationId }, context) => {
				const target = identityOf(repo) ?? repo;
				const { reads } = await readsAt(things, { at: (await whereOf(conversationId, context)).at }, context);
				const own = reads.find(({ listed }) => listed.inFile && sameRepo(listed.read.repo, target));

				const here = things.flatMap(({ ref }) =>
					(withTicks(ref, "read")?.notes.value ?? []).filter((note) => sameRepo(note.repo, target)),
				);

				return answered({ notes: [...(own?.listed.notes ?? []), ...here] });
			},
		}),
		defineTool({
			name: named("note"),
			description:
				"Leaves a note on a repo that is read, for every later session that reads it: one fact that took a while to find " +
				"out, in a sentence or two, true of the repo and not of your task. Answers `{}`.",
			parameters: obj({
				repo: RepoArg,
				text: NoteText,
				replaces: opt(described(str(), "The id of a note this one corrects.")),
				by: ReaderArg,
			}),
			structuredOutputSchema: obj({}),
			subject: ({ repo, text }) => ({ repo, text }),
			execute: async ({ repo, text, replaces, by }, { conversationId }, context) => {
				const from = await readerOf(by, conversationId, context);
				const { ref, target, at } = await holding(repo, from, conversationId, context);

				await chord(
					async (ctx) =>
						ref.note(
							{
								repo: target,
								text,
								...at,
								...(from !== undefined && { by: from }),
								...(replaces !== undefined && { replaces }),
							},
							ctx,
						),
					context,
				);

				return answered({});
			},
		}),
	];
}

async function searchIn(clones: Clones, read: Read, text: string, context: Context): Promise<Found> {
	const { path } = await clones.get(read, context);

	return { path, ...(await clones.search(path, text, context)) };
}
