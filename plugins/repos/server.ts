// The plugin on the server: what each repo reads and the notes, a value per thing, and the work on the repos' folders.
import { randomUUID } from "node:crypto";
import { arr, defineFacet, invalid, obj, str } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Checked, Notes, type Read, Reads, ReadsKind } from "./contract.ts";
import { reposPlugin } from "./plugin.ts";
import { identityOf, sameRepo } from "./src/identity.ts";
import {
	exists,
	getRepo,
	localFolder,
	packageName,
	readReposFile,
	repoOf,
	searchCode,
	versionUsed,
	writeReposFile,
} from "./src/machine.ts";
import { merged, parseReposFile, reposFileText, sameRead } from "./src/repos-file.ts";

const ReadsValue = reposPlugin.thingValue(ReadsKind, "list", { version: 1, schema: Reads, empty: [] });

const NotesValue = reposPlugin.thingValue(ReadsKind, "notes", { version: 1, schema: Notes, empty: [] });

const FoldersValue = reposPlugin.thingValue(ReadsKind, "folders", {
	version: 1,
	schema: arr(obj({ repo: str(), version: str(), path: str() })),
	empty: [],
});

export default defineFacet((host) => {
	thingServer(host, ReadsKind, {
		values: [ReadsValue, NotesValue, FoldersValue],
		implement: ({ thing, self }) => {
			const reads = ReadsValue.at(self, thing);
			const notes = NotesValue.at(self, thing);
			const folders = FoldersValue.at(self, thing);

			const folderOf = async ({ repo, version = "" }: Pick<Read, "repo" | "version">): Promise<string> => {
				const path = folders.value.value.find((f) => sameRepo(f.repo, repo) && f.version === version)?.path ?? "";

				return path !== "" && (await exists(path)) ? path : "";
			};

			const checked = async (read: Read, root: string | undefined): Promise<Checked> => {
				const uses = root === undefined ? undefined : await versionUsed(root, read);

				return { by: read.by, repo: read.repo, path: await folderOf(read), ...(uses !== undefined && { uses }) };
			};

			const found = (repo: string, by: string | undefined): Read => {
				const all = reads.value.value.filter((read) => sameRepo(read.repo, repo));
				const read = all.find((r) => by !== undefined && sameRepo(r.by, by)) ?? all[0];

				if (read === undefined) {
					throw invalid("args", `No repo here reads ${repo}. Add it first.`);
				}

				return read;
			};

			return {
				reads: () => reads.value,
				notes: () => notes.value,
				add: async ({ by, repo, version, reason, package: given }, ctx) => {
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

					await reads.update((all) => [...all.filter((other) => !sameRead(other, read)), read], ctx);

					return { read, path: got.path };
				},
				remove: async (key, ctx) => reads.update((all) => all.filter((read) => !sameRead(read, key)), ctx),
				note: async ({ repo, by, text, replaces }, ctx) => {
					const read = found(repo, by);

					if (replaces !== undefined && !notes.value.value.some(({ id }) => id === replaces)) {
						throw invalid("args", `No note ${replaces}.`);
					}

					const note = {
						id: replaces ?? randomUUID().slice(0, 8),
						repo: read.repo,
						text,
						on: new Date().toISOString().slice(0, 10),
						...(read.version !== undefined && { version: read.version }),
					};

					return notes.update((all) => [...all.filter(({ id }) => id !== replaces), note], ctx);
				},
				forget: async ({ note }, ctx) => notes.update((all) => all.filter(({ id }) => id !== note), ctx),
				check: async () => {
					const roots = new Map<string, Promise<string | undefined>>();

					const rootOf = async (by: string) => {
						const root = roots.get(by) ?? localFolder(by).catch(() => undefined);
						roots.set(by, root);

						return root;
					};

					return Promise.all(reads.value.value.map(async (read) => checked(read, await rootOf(read.by))));
				},
				told: async ({ folder }) => {
					const at = await repoOf(folder);

					if (at === undefined) {
						return { by: "", reads: [] };
					}

					const own = reads.value.value.filter((read) => sameRepo(read.by, at.repo));

					return { by: at.repo, reads: await Promise.all(own.map(async (read) => checked(read, at.root))) };
				},
				search: async ({ repo, by, text }) => {
					const read = found(repo, by);
					const path = await folderOf(read);

					if (path === "") {
						throw invalid("args", `${read.repo} isn't on this machine yet. Add it again to get it.`);
					}

					return { path, ...(await searchCode(path, text)) };
				},
				save: async ({ folder }) =>
					writeReposFile(folder, reposFileText({ reads: reads.value.value, notes: notes.value.value })),
				load: async ({ folder }, ctx) => {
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
