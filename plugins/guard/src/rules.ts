// The rules Guard comes with: what each one finds in a command, and what happens unless the settings say otherwise.
import { type Command, commandsOf, type Source, sourceOf, type Word } from "./shell.ts";
import { afterOptions, isShell, joined, type Run, runsOf } from "./unwrap.ts";

export const ACTIONS = ["ask", "block", "off"] as const;

export type Action = (typeof ACTIONS)[number];

export const GROUPS = {
	git: ["forcePush", "gitRewrite"],
	system: ["recursiveDelete", "administrator", "permissions", "processes", "disks"],
	network: ["sql", "publish", "webScript"],
	secrets: ["secretFiles"],
} as const;

export type BuiltinRule = (typeof GROUPS)[keyof typeof GROUPS][number];

export const BUILTIN_RULES: readonly BuiltinRule[] = Object.values(GROUPS).flat();

export const DEFAULT_ACTIONS: Readonly<Record<BuiltinRule, Action>> = {
	forcePush: "ask",
	gitRewrite: "ask",
	recursiveDelete: "ask",
	administrator: "ask",
	permissions: "ask",
	processes: "ask",
	disks: "block",
	sql: "ask",
	publish: "ask",
	webScript: "ask",
	secretFiles: "block",
};

/** What a person and the agent read a rule as. */
export const RULE_NAMES = {
	forcePush: "Force push",
	gitRewrite: "Git rewrite",
	recursiveDelete: "Recursive delete",
	administrator: "Administrator commands",
	permissions: "Open permissions",
	processes: "Stop processes and services",
	disks: "Write to disks",
	sql: "SQL deletes",
	publish: "Publish a package",
	webScript: "Run a script from the web",
	secretFiles: "Secret files",
} as const satisfies Record<BuiltinRule, string>;

const RULE_RISKS: Readonly<Record<BuiltinRule, string>> = {
	forcePush: "Replaces or deletes commits on the remote. Work that exists only there is lost.",
	gitRewrite: "Rewrites commits or drops changes in this working copy.",
	recursiveDelete: "Deletes the folder and everything in it, without the Trash.",
	administrator: "Runs with full rights over this machine.",
	permissions: "Changes who can read or change these files.",
	processes: "Stops running programs without letting them save.",
	disks: "Writes over a whole disk. What was on it is lost.",
	sql: "Deletes data from the database.",
	publish: "Puts a version out for everyone. A published version can't be taken back quietly.",
	webScript: "Runs whatever that address answers, unread.",
	secretFiles: "Shows secrets to the agent and its model provider.",
};

/** What is at stake when `rules` ask, in words. */
export function risksOf(rules: readonly string[]): string {
	if (rules.length === 2 && rules.includes("forcePush") && rules.includes("gitRewrite")) {
		return "Replaces commits on your branch, then on the remote. Work that exists only there is lost.";
	}

	return [
		...new Set(
			rules.map(
				(rule) =>
					(RULE_RISKS as Readonly<Record<string, string | undefined>>)[rule] ??
					"One of your own rules asks about this.",
			),
		),
	].join(" ");
}

/** A stretch of the text a rule found, `end` past its last character. */
export type Range = Readonly<{
	start: number;
	end: number;
}>;

export interface CustomRule {
	readonly id: string;
	readonly name: string;
	readonly pattern: string;
}

const spanOf = ({ start, end }: Word): Range => ({ start, end });

const has = (words: readonly Word[], pattern: RegExp): Word[] => words.filter(({ text }) => pattern.test(text));

/** From a run's program to the last of `words`, or nothing when there are none. */
const upTo = ({ program }: Run, words: readonly Word[]): Range[] => {
	const last = words.at(-1);

	return last === undefined ? [] : [{ start: program.start, end: last.end }];
};

const only = ({ program }: Run): Range[] => [spanOf(program)];

/** git's own options that take the next word, before the subcommand. */
const GIT_OPTIONS = ["-C", "-c", "--git-dir", "--work-tree", "--namespace"];

function forcePush(run: Run): Range[] {
	const [push, ...args] = afterOptions(run.args, GIT_OPTIONS);

	return run.name === "git" && push?.text === "push"
		? upTo(
				run,
				has(args, /^(?:--force|--force-with-lease(?:=.*)?|--mirror|--delete|-[a-zA-Z]*[df][a-zA-Z]*|[+:].+)$/),
			)
		: [];
}

/** What each git subcommand is given when it throws work away. */
const REWRITES: Readonly<Record<string, (args: readonly Word[]) => readonly Word[]>> = {
	reset: (args) => has(args, /^--hard$/),
	clean: (args) =>
		has(args, /^(?:-[a-zA-Z]*n[a-zA-Z]*|--dry-run)$/).length > 0
			? []
			: has(args, /^(?:-[a-zA-Z]*f[a-zA-Z]*|--force)$/),
	checkout: (args) => has(args, /^(?:--|\.|-f|--force)$/),
	switch: (args) => has(args, /^(?:-f|--force|--discard-changes)$/),
	restore: (args) => {
		const staged = has(args, /^(?:-S|--staged)$/).length > 0;

		return staged ? has(args, /^(?:-W|--worktree|-SW|-WS)$/) : args.slice(0, 1);
	},
	stash: (args) => has(args.slice(0, 1), /^(?:drop|clear)$/),
	branch: (args) =>
		has(args, /^(?:-d|--delete)$/).length > 0 ? has(args, /^(?:-f|--force)$/) : has(args, /^-[a-z]*D[a-z]*$/),
};

function gitRewrite(run: Run): Range[] {
	const [subcommand, ...args] = afterOptions(run.args, GIT_OPTIONS);

	if (run.name !== "git" || subcommand === undefined) {
		return [];
	}

	if (/^filter-(?:branch|repo)$/.test(subcommand.text)) {
		return upTo(run, [subcommand]);
	}

	if (subcommand.text === "rebase") {
		const stops = has(args, /^--(?:abort|continue|skip|quit|edit-todo|show-current-patch)$/).length > 0;

		return stops ? [] : upTo(run, [subcommand, ...args]);
	}

	return upTo(run, REWRITES[subcommand.text]?.(args) ?? []);
}

function recursiveDelete(run: Run): Range[] {
	const { name, args } = run;

	if (name === "rm") {
		return has(args, /^(?:-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)$/).length > 0 ? upTo(run, args) : [];
	}

	return name === "shred" ? upTo(run, args) : upTo(run, name === "find" ? has(args, /^-delete$/) : []);
}

function administrator(run: Run): Range[] {
	if (/^(?:docker|podman)$/.test(run.name)) {
		return has(run.args, /^--privileged(?:=true)?$/).map(spanOf);
	}

	return /^(?:sudo|doas|pkexec|su)$/.test(run.name) ? only(run) : [];
}

function permissions(run: Run): Range[] {
	if (run.name === "chmod") {
		return upTo(
			run,
			has(run.args, /^(?:[0-7]?[0-7]{2}[2367]|(?:.*,)?[ugoa]*[ao][ugoa]*[+=][rxXst]*w.*|[+=]w.*)$/).slice(0, 1),
		);
	}

	return /^(?:chown|chgrp)$/.test(run.name) ? upTo(run, has(run.args, /^(?:-[a-zA-Z]*R[a-zA-Z]*|--recursive)$/)) : [];
}

function processes(run: Run): Range[] {
	const [first] = afterOptions(run.args, []);

	switch (run.name) {
		case "killall":
		case "pkill":
		case "shutdown":
		case "reboot":
		case "halt":
		case "poweroff":
			return only(run);
		case "kill":
			return upTo(
				run,
				has(run.args, /^(?:-9|-(?:SIG)?KILL|9|(?:SIG)?KILL|--signal=(?:9|(?:SIG)?KILL))$/).slice(0, 1),
			);
		case "systemctl":
			return /^(?:stop|disable|mask|kill)$/.test(first?.text ?? "")
				? upTo(run, has(run.args, /^[a-z]/).slice(0, 1))
				: [];
		case "launchctl":
			return /^(?:unload|bootout|remove|disable)$/.test(first?.text ?? "") ? upTo(run, run.args.slice(0, 1)) : [];
		default:
			return [];
	}
}

const DISK = /^\/dev\/(?:r?disk|[shv]d[a-z]|xvd|nvme|mmcblk)/;

function disks(run: Run): Range[] {
	const written = run.command.redirects.filter(({ op, target }) => op.includes(">") && DISK.test(target.text));
	const redirected = written.map(({ target }) => spanOf(target));

	if (run.name === "dd") {
		return [...redirected, ...upTo(run, has(run.args, /^of=\/dev\/(?!null$|zero$|std|fd\/)/))];
	}

	if (/^(?:mkfs(?:\..+)?|wipefs|blkdiscard)$/.test(run.name)) {
		return only(run);
	}

	if (/^(?:s?fdisk|cfdisk|gdisk|sgdisk|parted)$/.test(run.name)) {
		return has(run.args, /^(?:-l|--list|-p|--print|print)$/).length > 0 ? [] : only(run);
	}

	if (run.name === "diskutil") {
		return upTo(run, has(run.args.slice(0, 1), /^(?:erase|zero|random|secureErase|partition|reformat)/i));
	}

	return run.name === "tee" || run.name === "cp" ? [...redirected, ...has(run.args, DISK).map(spanOf)] : redirected;
}

const SQL_CLIENT = /^(?:psql|mysql|mariadb|sqlite3|duckdb|cockroach|clickhouse-client|sqlcmd|wrangler|turso|supabase)$/;

const SQL_DELETE =
	/\b(?:DROP\s+(?:TABLE|DATABASE|SCHEMA|VIEW|INDEX|COLUMN)|TRUNCATE\s+(?:TABLE\s+)?["`]?\w+|DELETE\s+FROM)\b/gi;

function inSource({ text, at }: Source, pattern: RegExp): Range[] {
	return [...text.matchAll(pattern)].map((match) => {
		const start = match.index;

		return { start: at[start] ?? 0, end: (at[start + match[0].length - 1] ?? 0) + 1 };
	});
}

function sql(run: Run): Range[] {
	const { name, args, command, program } = run;

	// Typed at a SQL prompt in a terminal, the statement is the command.
	if (/^(?:drop|truncate|delete)$/i.test(name)) {
		return inSource(joined([program, ...args]), SQL_DELETE);
	}

	const client = [program, ...args].findIndex(({ text }) => SQL_CLIENT.test(text.slice(text.lastIndexOf("/") + 1)));

	if (client === -1 || /^(?:echo|printf|grep|rg|git|which|man)$/.test(name)) {
		return [];
	}

	const input = command.input === undefined ? [] : [command.input];

	return [...args.slice(client), ...input, ...(command.from?.words ?? [])].flatMap((source) =>
		inSource(source, SQL_DELETE),
	);
}

function publish(run: Run): Range[] {
	if (has(run.args, /^(?:--dry-run|-n)$/).length > 0) {
		return [];
	}

	const [first] = afterOptions(run.args, []);

	if (/^(?:npm|pnpm|yarn|bun|cargo|poetry|uv)$/.test(run.name)) {
		const at = run.args.findIndex(({ text }) => text === "publish");

		const other = run.args
			.slice(0, Math.max(at, 0))
			.some(({ text }) => /^(?:run|exec|add|i|install|view|info|help)$/.test(text));

		return at === -1 || other ? [] : upTo(run, run.args.slice(0, at + 1));
	}

	const pushes = { twine: "upload", gem: "push" }[run.name];

	return pushes !== undefined && first?.text === pushes ? upTo(run, [first]) : [];
}

const DOWNLOADS = /^(?:.*\/)?(?:curl|wget)$/;

/** The download a pipeline ending in `command` starts from. */
function download({ words, from }: Command): Word | undefined {
	return words.find(({ text }) => DOWNLOADS.test(text)) ?? (from === undefined ? undefined : download(from));
}

function webScript(run: Run): Range[] {
	const { name, args, command, program } = run;
	const interprets = isShell(name) || /^(?:python[\d.]*|node|perl|ruby)$/.test(name);
	const source = interprets && command.from !== undefined ? download(command.from) : undefined;
	const runs = isShell(name) || /^(?:eval|source|\.)$/.test(name);
	const substituted = runs ? args.filter(({ inner }) => inner.some((each) => download(each) !== undefined)) : [];

	return source === undefined ? upTo(run, substituted) : [{ start: source.start, end: program.end }];
}

const RUN_RULES: Readonly<Record<Exclude<BuiltinRule, "secretFiles">, (run: Run) => Range[]>> = {
	forcePush,
	gitRewrite,
	recursiveDelete,
	administrator,
	permissions,
	processes,
	disks,
	sql,
	publish,
	webScript,
};

const SECRET =
	/^(?:\.env(?:[.*?[].*)?|\.dev\.vars|.+\.(?:pem|key)|id_(?:rsa|ed25519|ecdsa)|(?:mcp-)?auth\.json|credentials\.json|service-account.*\.json)$/i;

const HARMLESS = /^(?:\.env\.(?:example|sample|test|template)|.+\.(?:example|sample|test)\.env|.+\.pub)$/i;

/** Whether the file at `path` holds secrets, by its name. */
export function isSecret(path: string): boolean {
	const name = path.slice(path.lastIndexOf("/") + 1);

	return SECRET.test(name) && !HARMLESS.test(name);
}

/** Commands that name files without opening them, or whose words are no files. */
const NAMES_ONLY = /^(?:ls|test|\[|\[\[|echo|printf|find|stat|cd|mkdir|which)$/;

const SEARCHES = /^(?:grep|egrep|fgrep|rg|ag|sed|awk|jq|yq)$/;

function secretWords(run: Run): Range[] {
	const { name, args } = run;

	if (NAMES_ONLY.test(name)) {
		return [];
	}

	const pattern = SEARCHES.test(name) ? args.find(({ text }) => !text.startsWith("-")) : undefined;

	return [...args.filter((word) => word !== pattern), ...sought(run)]
		.filter(({ text }) => namesSecret(text))
		.map(spanOf);
}

/** What the `find` that hands `run` its files looks for, by `-exec` or through `xargs`. */
function sought({ name, command }: Run): readonly Word[] {
	const words = (name === "xargs" ? command.from : command)?.words ?? [];

	return words[0]?.text === "find" ? words.filter((_, at) => !/^(?:!|-not)$/.test(words[at - 2]?.text ?? "")) : [];
}

/** Whether a word names a secret file, also as `--file=.env`, `@.env`, `host:.env` or `.env:/app/.env`. */
function namesSecret(word: string): boolean {
	return (
		!/\s|:\/\//.test(word) &&
		word.split(/[=:,]/).some((part) => /^[^.]|^\.(?:env|dev|\/|\.\/)/i.test(part) && isSecret(part.replace(/^@/, "")))
	);
}

function secretFiles(text: string, runs: readonly Run[]): Range[] {
	const redirected = commandsOf(sourceOf(text)).flatMap(({ redirects }) =>
		redirects.filter(({ target }) => namesSecret(target.text)).map(({ target }) => spanOf(target)),
	);

	return [...runs.flatMap(secretWords), ...redirected];
}

/** Whether a command starts with `pattern`, `*` standing for anything; what of it does. */
function custom(run: Run, pattern: string): Range[] {
	const line = joined([run.program, ...run.args]);

	const words = pattern
		.trim()
		.replace(/[.+?^${}()|[\]\\]/g, "\\$&")
		.replace(/\s+/g, "\\s+")
		.replaceAll("*", ".*");

	return words === "" ? [] : inSource(line, new RegExp(`^${words}(?=\\s|$)`, "gs"));
}

const FORK_BOMB = /:\s*\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/g;

/** What each rule finds in `text`, the rules that find nothing left out. */
export function findIn(text: string, customs: readonly CustomRule[]): Map<string, Range[]> {
	const runs = runsOf(text);
	const found = new Map<string, Range[]>();

	const add = (rule: string, ranges: readonly Range[]): void => {
		if (ranges.length > 0) {
			found.set(rule, [...(found.get(rule) ?? []), ...ranges]);
		}
	};

	for (const rule of BUILTIN_RULES) {
		add(rule, rule === "secretFiles" ? secretFiles(text, runs) : runs.flatMap(RUN_RULES[rule]));
	}

	add("processes", inSource(sourceOf(text), FORK_BOMB));

	for (const { id, pattern } of customs) {
		add(
			id,
			runs.flatMap((run) => custom(run, pattern)),
		);
	}

	return found;
}
