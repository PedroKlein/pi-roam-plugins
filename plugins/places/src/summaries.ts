// What the index answers from the store's rows: each place's path from Global, and each workstream. Pure.
import type { Static } from "@earendil-works/pi-roam/v1";
import type { WorkstreamSummary } from "../contract.ts";
import type { PlaceRow } from "./store.ts";

type Row = Static<typeof PlaceRow>;

/** `workspace` and the places it sits in, outermost first; none when it isn't among `rows`. */
export function chainOf(rows: readonly Row[], workspace: string): Row[] {
	const row = rows.find((each) => each.workspace === workspace);

	return row === undefined ? [] : [...chainOf(rows, row.parent), row];
}

/** "Global → Work → kms" for `workspace`. */
export function pathOf(rows: readonly Row[], workspace: string): string {
	return ["Global", ...chainOf(rows, workspace).map(({ name }) => name)].join(" → ");
}

/** Every workstream among `rows`. */
export function summaries(rows: readonly Row[]): Static<typeof WorkstreamSummary>[] {
	return rows
		.filter((row) => row.kind === "workstream")
		.map(({ workspace, name, repos, memory, configFolder }) => ({
			workstream: workspace,
			name,
			path: pathOf(rows, workspace),
			repos: [...repos],
			memory,
			configFolder,
		}));
}
