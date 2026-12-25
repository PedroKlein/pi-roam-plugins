// The index's answers: each workstream with its path from Global, from the store's rows. Pure.

/** A place as the store keeps it. */
interface Row {
	readonly workspace: string;
	readonly kind: string;
	readonly parent: string;
	readonly name: string;
	readonly configFolder: string;
	readonly memory: string;
	readonly repos: readonly string[];
}

/** A workstream as the index answers it. */
export interface Summary {
	readonly workstream: string;
	readonly name: string;
	readonly path: string;
	readonly repos: string[];
	readonly memory: string;
	readonly configFolder: string;
}

/** Every workstream among `rows`, each with its path ("Global → Work → kms"). */
export function summaries(rows: readonly Row[]): Summary[] {
	const byId = new Map(rows.map((row) => [row.workspace, row]));

	const pathOf = (workspace: string, seen: ReadonlySet<string>): string => {
		const row = byId.get(workspace);

		if (row === undefined || seen.has(workspace)) {
			return "Global";
		}

		return `${pathOf(row.parent, new Set([...seen, workspace]))} → ${row.name}`;
	};

	return rows
		.filter((row) => row.kind === "workstream")
		.map((row) => ({
			workstream: row.workspace,
			name: row.name,
			path: pathOf(row.workspace, new Set()),
			repos: [...row.repos],
			memory: row.memory,
			configFolder: row.configFolder,
		}));
}
