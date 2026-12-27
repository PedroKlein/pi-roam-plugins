import type { Static } from "@earendil-works/pi-roam/v1";
import type { LocalRepo as LocalRepoSchema } from "../contract.ts";
import { repoWords } from "./connections.ts";

export type LocalRepo = Static<typeof LocalRepoSchema>;

/** The `repos` whose name stands in `text` as a word of its own, in the order they are named. */
export function reposNamed(text: string, repos: readonly string[]): readonly string[] {
	const words = text.toLowerCase();

	return repos
		.map((repo) => ({ repo, at: positionOf(repoWords(repo).name.toLowerCase(), words) }))
		.filter(({ at }) => at !== -1)
		.toSorted((a, b) => a.at - b.at)
		.map(({ repo }) => repo);
}

function positionOf(name: string, text: string): number {
	const literal = name.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

	return text.search(new RegExp(String.raw`(?<![\w.-])${literal}(?![\w-]|\.\w)`));
}
