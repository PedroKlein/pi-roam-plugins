// The plugin on the server: what each repo reads and the notes, a value per thing, and the work on the repos' folders.
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { arr, defineFacet, invalid, obj, str } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Listed, type Note, Notes, type Read, type Reader, Reads, ReadsKind } from "./contract.ts";
import { reposPlugin } from "./plugin.ts";
import { identityOf, sameRepo } from "./src/identity.ts";
import { changeList, deleteList, type Entry, type KeptList, LIST_FILE, listText, readList } from "./src/list-file.ts";
import {
	committed,
	exists,
	getRepo,
	localFolder,
	manifestsOf,
	packageName,
	readReposFile,
	repoOf,
	searchCode,
	visibilityOf,
	writeReposFile,
} from "./src/machine.ts";
import { merged, parseReposFile, reposFileText, sameRead } from "./src/repos-file.ts";
import { checkThisDevice, isThisDevice, mayUseThisDevice } from "./src/this-device.ts";
import { versionUsed } from "./src/versions.ts";

const ReadsValue = reposPlugin.thingValue(ReadsKind, "list", { version: 1, schema: Reads, empty: [] });

const NotesValue = reposPlugin.thingValue(ReadsKind, "notes", { version: 1, schema: Notes, empty: [] });

const FoldersValue = reposPlugin.thingValue(ReadsKind, "folders", {
	version: 1,
	schema: arr(obj({ repo: str(), version: str(), path: str() })),
	empty: [],
});

const FilesValue = reposPlugin.thingValue(ReadsKind, "list-files", {
	version: 1,
	schema: arr(obj({ by: str(), seen: str() })),
	empty: [],
});

/** A repo's folder on this machine, and the list in it. */
interface Place {
	readonly root: string | undefined;
	readonly kept: KeptList | undefined;
}

export default defineFacet((host) => {
	thingServer(host, ReadsKind, {
		values: [ReadsValue, NotesValue, FoldersValue, FilesValue],
		implement: ({ thing, workspace, caller, self }) => {
			const reads = ReadsValue.at(self, thing);
			const notes = NotesValue.at(self, thing);
			const folders = FoldersValue.at(self, thing);
			const files = FilesValue.at(self, thing);
			type Context = Parameters<typeof reads.update>[1];

			const checkDevice = async (ctx: Context): Promise<void> => checkThisDevice(workspace, caller, ctx);

			const folderOf = async ({ repo, version = "" }: Pick<Read, "repo" | "version">): Promise<string> => {
				const path = folders.value.value.find((f) => sameRepo(f.repo, repo) && f.version === version)?.path ?? "";

				return path !== "" && (await exists(path)) ? path : "";
			};

			const notesHere = (repo: string): readonly Note[] =>
				notes.value.value.filter((note) => sameRepo(note.repo, repo));

			const readsHere = (by: string): readonly Entry[] =>
				reads.value.value
					.filter((read) => sameRepo(read.by, by))
					.map((read) => ({ read, notes: notesHere(read.repo) }));

			const mark = async (by: string, text: string, ctx: Context): Promise<void> => {
				const seen = createHash("sha256").update(text).digest("hex").slice(0, 8);

				if (!files.value.value.some((file) => sameRepo(file.by, by) && file.seen === seen)) {
					await files.update((all) => [...all.filter((file) => !sameRepo(file.by, by)), { by, seen }], ctx);
				}
			};

			/** Where `by` is: the checkout `at` when it is one of it, else its default folder; the one with a list first. */
			const placeOf = async (by: string, at: string | undefined, ctx: Context): Promise<Place> => {
				const own = at === undefined ? undefined : await repoOf(at);
				const checkout = own !== undefined && sameRepo(own.repo, by) ? own.root : undefined;
				const known = files.value.value.some((file) => sameRepo(file.by, by));
				const main = checkout === undefined || known ? await localFolder(by).catch(() => undefined) : undefined;

				for (const root of new Set([checkout, main])) {
					const kept = root === undefined ? undefined : await readList(root, by);

					if (kept !== undefined) {
						// Checkouts of other branches hold other texts: only the default folder's, which the page shows, counts.
						if (root === main || !known) {
							await mark(by, kept.text, ctx);
						}

						return { root, kept };
					}
				}

				return { root: checkout ?? main, kept: undefined };
			};

			/** `placeOf` for a repo the caller names: nowhere for one who may not read this machine's folders. */
			const placeFor = async (by: string, at: string | undefined, ctx: Context): Promise<Place> =>
				(await mayUseThisDevice(workspace, caller, ctx))
					? placeOf(by, at, ctx)
					: { root: undefined, kept: undefined };

			const entriesOf = (by: string, { kept }: Place) => {
				const inFile = kept?.problem === undefined ? (kept?.entries ?? []) : [];
				const rest = readsHere(by).filter(({ read }) => !inFile.some((entry) => sameRead(entry.read, read)));

				return { inFile, rest };
			};

			const readerOf = async (by: string, place: Place, isUnpublished: (repo: string) => Promise<boolean>) => {
				const { root, kept } = place;
				const { inFile, rest } = entriesOf(by, place);
				const isPinned = [...inFile, ...rest].some(({ read }) => read.version !== undefined);
				const manifests = root !== undefined && isPinned ? await manifestsOf(root) : [];

				const listed = async ({ read, notes: own }: Entry, stays: boolean, isInFile: boolean): Promise<Listed> => {
					const uses = versionUsed(manifests, read);

					return {
						read,
						notes: [...own],
						path: await folderOf(read),
						...(uses !== undefined && { uses }),
						inFile: isInFile,
						unpublished: stays,
					};
				};

				const file = root !== undefined &&
					kept !== undefined && {
						file: {
							path: join(root, LIST_FILE),
							committed: await committed(root, LIST_FILE),
							...(kept.problem !== undefined && { problem: kept.problem }),
						},
					};

				const reader: Reader = {
					by,
					...file,
					reads: await Promise.all([
						...inFile.map(async (entry) => listed(entry, false, true)),
						...rest.map(async (entry) =>
							listed(entry, kept !== undefined && (await isUnpublished(entry.read.repo)), false),
						),
					]),
				};

				return reader;
			};

			const found = async (repo: string, by: string | undefined, at: string | undefined, ctx: Context) => {
				if (by !== undefined) {
					const place = await placeFor(by, at, ctx);
					const { inFile, rest } = entriesOf(by, place);
					const kept = inFile.find(({ read }) => sameRepo(read.repo, repo));
					const own = rest.find(({ read }) => sameRepo(read.repo, repo));

					if (kept !== undefined) {
						return { read: kept.read, root: place.root };
					}

					if (own !== undefined) {
						return { read: own.read };
					}

					if (place.kept?.problem !== undefined) {
						throw invalid("args", place.kept.problem);
					}
				}

				const read = reads.value.value.find((other) => sameRepo(other.repo, repo));

				if (read === undefined) {
					throw invalid("args", `No repo here reads ${repo}. Add it first.`);
				}

				return { read };
			};

			const change = async (
				{ by, root }: { readonly by: string; readonly root: string },
				edit: (entries: readonly Entry[]) => readonly Entry[],
				ctx: Context,
			): Promise<void> => {
				const text = await changeList(root, by, edit);

				if (root === (await localFolder(by).catch(() => undefined))) {
					await mark(by, text, ctx);
				}
			};

			const dropHere = async (dropped: readonly Read[], ctx: Context): Promise<void> => {
				await reads.update((all) => all.filter((read) => !dropped.some((other) => sameRead(read, other))), ctx);

				await notes.update(
					(all) =>
						all.filter(
							({ repo }) =>
								!dropped.some((read) => sameRepo(read.repo, repo)) ||
								reads.value.value.some((read) => sameRepo(read.repo, repo)),
						),
					ctx,
				);
			};

			const moveOf = async (by: string, ctx: Context) => {
				await checkDevice(ctx);
				const root = await localFolder(by);

				if (root === undefined) {
					throw invalid("args", `${by} isn't on this machine.`);
				}

				const place = await placeOf(by, undefined, ctx);

				if (place.kept?.problem !== undefined) {
					throw invalid("args", place.kept.problem);
				}

				const { inFile, rest } = entriesOf(by, place);
				const held = await Promise.all(rest.map(async ({ read }) => unpublished(by, read.repo)));

				return {
					root,
					inFile,
					moves: rest.filter((_entry, index) => held[index] !== true),
					stays: rest.filter((_entry, index) => held[index] === true),
				};
			};

			return {
				reads: () => reads.value,
				notes: () => notes.value,
				listFiles: () => files.value,
				add: async ({ by, repo, version, reason, package: given, at }, ctx) => {
					await checkDevice(ctx);
					const reader = identified(by);
					const target = identified(repo);

					if (sameRepo(reader, target)) {
						throw invalid("args", "A repo can't read itself.");
					}

					const got = await getRepo(target, version).catch((error: unknown) => {
						throw invalid("args", error instanceof Error ? error.message : String(error));
					});

					const name = given ?? (await packageName(got.path));

					const read: Read = {
						by: reader,
						repo: target,
						...(got.version !== undefined && { version: got.version }),
						reason,
						...(name !== undefined && { package: name }),
					};

					const folder = { repo: target, version: got.version ?? "", path: got.path };

					await folders.update(
						(all) => [
							...all.filter((f) => !(sameRepo(f.repo, folder.repo) && f.version === folder.version)),
							folder,
						],
						ctx,
					);

					const place = await placeOf(reader, at, ctx);
					const { inFile } = entriesOf(reader, place);
					const already = inFile.some((entry) => sameRead(entry.read, read));

					if (
						place.root === undefined ||
						place.kept === undefined ||
						(!already && (await unpublished(reader, target)))
					) {
						await reads.update((all) => [...all.filter((other) => !sameRead(other, read)), read], ctx);

						return { read, path: got.path };
					}

					const moved = readsHere(reader).filter((entry) => sameRead(entry.read, read));

					await change(
						{ by: reader, root: place.root },
						(all) => [
							...all.filter((entry) => !sameRead(entry.read, read)),
							{ read, notes: (all.find((entry) => sameRead(entry.read, read)) ?? moved[0])?.notes ?? [] },
						],
						ctx,
					);

					if (moved.length > 0) {
						await dropHere([read], ctx);
					}

					return { read, path: got.path, file: join(place.root, LIST_FILE) };
				},
				record: async (read, ctx) =>
					reads.update((all) => [...all.filter((other) => !sameRead(other, read)), read], ctx),
				reaches: async ({ machine }, ctx) =>
					(await isThisDevice(machine, ctx)) && (await mayUseThisDevice(workspace, caller, ctx)),
				remove: async ({ by, repo, at }, ctx) => {
					const { read, root } = await found(repo, by, at, ctx);

					if (root !== undefined) {
						await change({ by, root }, (all) => all.filter((entry) => !sameRead(entry.read, read)), ctx);
					}

					return reads.update((all) => all.filter((other) => !sameRead(other, { by, repo })), ctx);
				},
				note: async ({ repo, by, text, replaces, at }, ctx) => {
					const { read, root } = await found(repo, by, at, ctx);

					const note = {
						id: replaces ?? randomUUID().slice(0, 8),
						repo: read.repo,
						text,
						on: new Date().toISOString().slice(0, 10),
						...(read.version !== undefined && { version: read.version }),
					};

					const noted = (all: readonly Note[]): Note[] => {
						if (replaces !== undefined && !all.some(({ id }) => id === replaces)) {
							throw invalid("args", `No note ${replaces}.`);
						}

						return [...all.filter(({ id }) => id !== replaces), note];
					};

					if (root === undefined) {
						return notes.update((all) => noted(all), ctx);
					}

					return change(
						{ by: read.by, root },
						(all) =>
							all.map((entry) =>
								sameRead(entry.read, read) ? { read: entry.read, notes: noted(entry.notes) } : entry,
							),
						ctx,
					).then(() => null);
				},
				forget: async ({ note, by }, ctx) => {
					const place = by === undefined ? undefined : await placeFor(by, undefined, ctx);
					const without = (all: readonly Note[]): Note[] => all.filter(({ id }) => id !== note);

					if (
						by !== undefined &&
						place?.root !== undefined &&
						place.kept?.problem === undefined &&
						place.kept !== undefined
					) {
						await change(
							{ by, root: place.root },
							(all) => all.map((entry) => ({ read: entry.read, notes: without(entry.notes) })),
							ctx,
						);
					}

					return notes.update((all) => without(all), ctx);
				},
				check: async (_args, ctx) => {
					const readers = new Map(
						[...reads.value.value, ...files.value.value].map(({ by }) => [by.toLowerCase(), by] as const),
					);

					return Promise.all(
						[...readers.values()].map(async (by) =>
							readerOf(by, await placeFor(by, undefined, ctx), async (repo) => unpublished(by, repo)),
						),
					);
				},
				told: async ({ at, by: given }, ctx) => {
					const here = at !== undefined && (await mayUseThisDevice(workspace, caller, ctx)) ? at : undefined;
					const by = given ?? (here === undefined ? undefined : (await repoOf(here))?.repo);

					return by === undefined
						? { by: "", reads: [] }
						: readerOf(by, await placeFor(by, here, ctx), async () => Promise.resolve(false));
				},
				search: async ({ repo, by, text, at }, ctx) => {
					await checkDevice(ctx);
					const { read } = await found(repo, by, at, ctx);
					const path = await folderOf(read);

					if (path === "") {
						throw invalid("args", `${read.repo} isn't on this machine yet. Add it again to get it.`);
					}

					return { path, ...(await searchCode(path, text)) };
				},
				preview: async ({ by }, ctx) => {
					const { inFile, moves, stays } = await moveOf(by, ctx);

					return {
						text: listText([...inFile, ...moves]),
						stays: stays.map(({ read }) => read.repo),
						visibility: await visibilityOf(by),
					};
				},
				keep: async ({ by }, ctx) => {
					const { root, moves } = await moveOf(by, ctx);

					await change(
						{ by, root },
						(all) => [...all, ...moves.filter(({ read }) => !all.some((entry) => sameRead(entry.read, read)))],
						ctx,
					);

					await dropHere(
						moves.map(({ read }) => read),
						ctx,
					);

					return null;
				},
				unkeep: async ({ by }, ctx) => {
					const { root, inFile } = await moveOf(by, ctx);
					const back = inFile.map(({ read }) => read);

					await reads.update(
						(all) => [...all.filter((read) => !back.some((r) => sameRead(r, read))), ...back],
						ctx,
					);

					await notes.update(
						(all) => [
							...all,
							...inFile
								.flatMap((entry) => entry.notes)
								.filter(
									(note) => !all.some(({ repo, text }) => sameRepo(repo, note.repo) && text === note.text),
								),
						],
						ctx,
					);

					await deleteList(root);

					return files.update((all) => all.filter((file) => !sameRepo(file.by, by)), ctx);
				},
				save: async ({ folder }, ctx) => {
					await checkDevice(ctx);

					return writeReposFile(folder, reposFileText({ reads: reads.value.value, notes: notes.value.value }));
				},
				load: async ({ folder }, ctx) => {
					await checkDevice(ctx);
					const text = await readReposFile(folder);

					if (text === undefined) {
						throw invalid("args", `There is no repos.json in ${folder}.`);
					}

					const file = parsed(text);
					await reads.update((all) => [...merged({ reads: all, notes: [] }, file).reads], ctx);

					return notes.update((all) => [...merged({ reads: [], notes: all }, file).notes], ctx);
				},
			};
		},
	});
});

/** Whether the file of `by` would tell people about a repo that they can't see. */
async function unpublished(by: string, repo: string): Promise<boolean> {
	return (await visibilityOf(by)) === "public" && (await visibilityOf(repo)) !== "public";
}

function identified(repo: string): string {
	const identity = identityOf(repo);

	if (identity === undefined) {
		throw invalid("args", `Not a repo URL or host/owner/repo: ${repo}`);
	}

	return identity;
}

function parsed(text: string): ReturnType<typeof parseReposFile> {
	try {
		return parseReposFile(text);
	} catch (error) {
		throw invalid("args", error instanceof Error ? error.message : String(error));
	}
}
