// `.roam/repos.json`: what one repo reads and the notes on it, kept in that repo. Server code only.
import { createHash } from "node:crypto";
import { lstat, mkdir, readFile, rename, rm, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { arr, checkValue, invalid, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { type Note, NoteText, PackageName, type Read, Reason, RepoIdentity, Version } from "../contract.ts";

const FOLDER = ".roam";
const NAME = "repos.json";

/** The file's path inside its repo. */
export const LIST_FILE = `${FOLDER}/${NAME}`;

const FileNote = obj({ on: str({ pattern: "^\\d{4}-\\d{2}-\\d{2}$" }), version: opt(Version), text: NoteText });

const FileRead = obj({
	repo: RepoIdentity,
	version: opt(Version),
	reason: Reason,
	package: opt(PackageName),
	notes: opt(arr(FileNote, { max: 500 })),
});

const ListFile = obj({ reads: arr(FileRead, { max: 200 }) });

/** A repo that is read, with the notes on it. */
export interface Entry {
	readonly read: Read;
	readonly notes: readonly Note[];
}

/** The list `root` keeps: its text, and what it holds or why it can't be used. `undefined` without a file. */
export type KeptList =
	| { readonly text: string; readonly entries: readonly Entry[]; readonly problem?: undefined }
	| { readonly text: string; readonly problem: string };

export async function readList(root: string, by: string): Promise<KeptList | undefined> {
	let text: string;

	try {
		text = await readFile(join(root, LIST_FILE), "utf8");
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "ENOENT"
			? undefined
			: { text: "", problem: `${LIST_FILE} can't be read.` };
	}

	return parsed(text, by);
}

export function listText(entries: readonly Entry[]): string {
	const reads = entries
		.toSorted((a, b) => a.read.repo.localeCompare(b.read.repo))
		.map(({ read: { by: _by, ...read }, notes }) => ({
			...read,
			...(notes.length > 0 && {
				notes: notes.map(({ on, version, text }) => ({ on, ...(version !== undefined && { version }), text })),
			}),
		}));

	return `${JSON.stringify({ reads } satisfies Static<typeof ListFile>, null, 2)}\n`;
}

const queues = new Map<string, Promise<unknown>>();

/** Writes `change` of what `root`'s file holds, one change at a time; a file that can't be used is left alone. */
export async function changeList(
	root: string,
	by: string,
	change: (entries: readonly Entry[]) => readonly Entry[],
): Promise<string> {
	const work = async (): Promise<string> => {
		const kept = await readList(root, by);

		if (kept?.problem !== undefined) {
			throw invalid("args", kept.problem);
		}

		const text = listText(change(kept?.entries ?? []));

		// The repo may format its files in another way: only a change of what is in it is worth a diff.
		if (kept !== undefined && text === listText(kept.entries)) {
			return kept.text;
		}

		await write(root, text);

		return text;
	};

	const before = queues.get(root) ?? Promise.resolve();
	const done = before.then(work, work);
	queues.set(root, done);

	try {
		return await done;
	} finally {
		if (queues.get(root) === done) {
			queues.delete(root);
		}
	}
}

export async function deleteList(root: string): Promise<void> {
	await rm(join(root, LIST_FILE), { force: true });
	await rmdir(join(root, FOLDER)).catch(() => undefined);
}

/** A repo comes from anyone, so a link in it must not lead a write out of it. */
async function write(root: string, text: string): Promise<void> {
	const folder = join(root, FOLDER);
	const path = join(folder, NAME);

	for (const at of [folder, path]) {
		if ((await lstat(at).catch(() => undefined))?.isSymbolicLink() === true) {
			throw invalid("args", `${LIST_FILE} is a link, so it isn't written.`);
		}
	}

	await mkdir(folder, { recursive: true });
	await writeFile(`${path}.new`, text);
	await rename(`${path}.new`, path);
}

function parsed(text: string, by: string): KeptList {
	let file: unknown;

	try {
		file = JSON.parse(text);
	} catch {
		return { text, problem: `${LIST_FILE} isn't valid JSON.` };
	}

	const wrong = checkValue(ListFile, file);

	if (wrong !== undefined) {
		return { text, problem: `${LIST_FILE} isn't a list of repos to read: ${JSON.stringify(wrong)}` };
	}

	return {
		text,
		entries: (file as Static<typeof ListFile>).reads.map(({ notes = [], ...read }) => ({
			read: { by, ...read },
			notes: notes.map((note) => ({ id: noteId(read.repo, note.text), repo: read.repo, ...note })),
		})),
	};
}

/** The file holds no ids: a note's comes from its words. */
function noteId(repo: string, text: string): string {
	return createHash("sha256").update(`${repo.toLowerCase()}\n${text}`).digest("hex").slice(0, 8);
}
