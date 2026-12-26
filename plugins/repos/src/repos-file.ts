// `repos.json`: what each repo reads and the notes, in a form people can review in a pull request. Folders of this
// machine stay out of it.
import { arr, checkValue, obj, opt, type Static } from "@earendil-works/pi-roam/v1";
import { Note, type Notes, Read, type Reads } from "../contract.ts";
import { sameRepo } from "./identity.ts";

const ReposFile = obj({ reads: arr(Read), notes: opt(arr(Note)) });

export interface Kept {
	readonly reads: Static<typeof Reads>;
	readonly notes: Static<typeof Notes>;
}

export function reposFileText({ reads, notes }: Kept): string {
	const sorted = {
		reads: reads.toSorted((a, b) => a.by.localeCompare(b.by) || a.repo.localeCompare(b.repo)),
		notes: notes.toSorted((a, b) => a.repo.localeCompare(b.repo) || a.on.localeCompare(b.on)),
	};

	return `${JSON.stringify(sorted, null, "\t")}\n`;
}

export function parseReposFile(text: string): Kept {
	const file: unknown = JSON.parse(text);
	const wrong = checkValue(ReposFile, file);

	if (wrong !== undefined) {
		throw new Error(`repos.json: ${JSON.stringify(wrong)}`);
	}

	const { reads, notes = [] } = file as Static<typeof ReposFile>;

	return { reads, notes };
}

/** `kept` with what `file` adds; where both say how a repo is read, or hold a note, the file's stands. */
export function merged(kept: Kept, file: Kept): Kept {
	return {
		reads: [...kept.reads.filter((read) => !file.reads.some((other) => sameRead(read, other))), ...file.reads],
		notes: [...kept.notes.filter(({ id }) => !file.notes.some((other) => other.id === id)), ...file.notes],
	};
}

export function sameRead(a: Pick<Read, "by" | "repo">, b: Pick<Read, "by" | "repo">): boolean {
	return sameRepo(a.by, b.by) && sameRepo(a.repo, b.repo);
}
