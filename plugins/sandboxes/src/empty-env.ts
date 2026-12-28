// Files that aren't there: what Roam asks of a folder before a session may start in it, answered without a machine.
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/server";

type Answer = (...args: readonly unknown[]) => unknown;

const EMPTY: Readonly<Record<string, (path: string) => unknown>> = {
	canonicalPath: (path) => ({ ok: true, value: path }),
	fileInfo: (path) => ({
		ok: true,
		value: { name: path.slice(path.lastIndexOf("/") + 1), path, kind: "directory", size: 0, mtimeMs: 0 },
	}),
	listDir: () => ({ ok: true, value: [] }),
	exists: () => ({ ok: true, value: true }),
	createDir: () => ({ ok: true, value: undefined }),
};

/** Every folder that `isEmpty` names is there and empty. `looks` answer for other paths, `others` for the rest. */
export function emptyEnv(
	id: string,
	{
		isEmpty,
		looks = {},
		others,
	}: {
		readonly isEmpty: (path: string) => boolean;
		readonly looks?: Readonly<Record<string, Answer>>;
		readonly others: Answer;
	},
): ExecutionEnv {
	const known: Readonly<Record<string, unknown>> = { id, cwd: "/", cleanup: async () => Promise.resolve(), ...looks };

	return new Proxy({} as ExecutionEnv, {
		get: (_target, key) => {
			if (typeof key !== "string" || key === "then") {
				return undefined;
			}

			const empty = EMPTY[key];
			const other = known[key] ?? others;

			return empty === undefined
				? other
				: async (path: unknown, ...rest: readonly unknown[]) =>
						await Promise.resolve(
							typeof path === "string" && isEmpty(path) ? empty(path) : (other as Answer)(path, ...rest),
						);
		},
	});
}
