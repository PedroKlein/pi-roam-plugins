// Opens an app: the running one where there is one, else a new terminal with its command.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import type { App } from "../contract.ts";
import type { TerminalRow } from "./roam-terminals.ts";
import type { SessionHere } from "./session-here.ts";
import type { Words } from "./words.ts";

/** What a new terminal gets before the page fits it to its box. */
const SIZE = { cols: 120, rows: 32 };

/** A saved app or a typed command; without a command, a shell. */
export type Openable = Pick<App, "name" | "repo" | "pattern"> & {
	readonly command?: string;
	readonly tells?: boolean;
};

/** Stands for a shell where an address names an app. */
export const SHELL = "shell";

const isSame = (a: Location, b: Location): boolean => a.machine === b.machine && a.folder === b.folder;

/** The app's terminal that runs at `location`. */
export function runningAt(
	rows: readonly TerminalRow[],
	name: string,
	location: Location | null,
): TerminalRow | undefined {
	return rows.findLast(
		(row) => row.name === name && row.run.kind === "running" && location !== null && isSame(row.location, location),
	);
}

/** The terminal of `app` at `at`, or where the app belongs; `undefined` when a person must pick a folder first. */
export async function openApp(
	here: SessionHere,
	app: Openable,
	at: Location | undefined,
	t: Words,
	context: Context,
): Promise<TerminalId | undefined> {
	const { runner, rows, terminals, works, mayOpen } = here;
	const configure = runner?.can.configure;

	if (configure === undefined || !mayOpen) {
		throw new Error(t("mayNotOpen"));
	}

	const location = at ?? (app.repo === undefined ? works : await configure.folderOf({ repo: app.repo }, context));

	if (location === null) {
		if (app.repo === undefined) {
			return undefined;
		}

		throw new Error(t("repoNotHere", app.name, app.repo));
	}

	const { name, command, tells, pattern } = app;
	const running = command === undefined ? undefined : runningAt(rows, name, location);

	if (running !== undefined) {
		return running.terminal;
	}

	const opening = { at: location, name, size: SIZE, scheme: schemeNow() };
	const { terminal } = await terminals.open(opening, context);

	if (command === undefined) {
		return terminal;
	}

	const wait = tells === true ? { wait: pattern === undefined ? {} : { pattern } } : {};
	await configure.run({ terminal, command, ...wait }, context);

	const over = rows.filter((row) => row.name === name && row.run.kind === "ended" && isSame(row.location, location));
	await Promise.all(over.map(async (row) => terminals.close({ terminal: row.terminal }, context)));

	return terminal;
}

/** Whether the page is light or dark, for what an app draws before the terminal knows. */
function schemeNow(): "light" | "dark" {
	const chosen = document.documentElement.dataset["colorScheme"];

	if (chosen === "light" || chosen === "dark") {
		return chosen;
	}

	return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
