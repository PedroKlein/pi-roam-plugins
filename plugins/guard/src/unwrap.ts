// What a command line really runs: past `sudo`, `env`, `xargs` and the like, inside `sh -c "…"`, `eval`, `ssh host "…"`
// and `find -exec`, and what is piped into a shell.
import { type Command, commandsOf, type Source, sourceOf, type Word } from "./shell.ts";

/** One program run: its name without a folder, its arguments, and where it stands in the text. */
export interface Run {
	readonly name: string;
	readonly args: readonly Word[];
	readonly program: Word;
	readonly command: Command;
}

const RESERVED = new Set(["if", "then", "elif", "else", "while", "until", "do", "{", "!", "time", "coproc"]);

const ASSIGNMENT = /^[A-Za-z_]\w*\+?=/;

/** Programs that run the command after them, with their options that take a value of their own. */
const WRAPPERS: Readonly<Record<string, readonly string[]>> = {
	sudo: ["-u", "-g", "-h", "-p", "-C", "-D", "-R", "-T", "-U", "--user", "--group", "--chdir"],
	doas: ["-u", "-C"],
	pkexec: ["--user"],
	env: ["-u", "-C", "-S", "--unset", "--chdir"],
	xargs: ["-n", "-I", "-P", "-L", "-d", "-s", "-E", "-a", "--max-args", "--max-procs", "--replace", "--delimiter"],
	nice: ["-n"],
	ionice: ["-c", "-n"],
	timeout: ["-s", "-k", "--signal", "--kill-after"],
	stdbuf: ["-i", "-o", "-e"],
	caffeinate: ["-t", "-w"],
	command: [],
	builtin: [],
	exec: ["-a"],
	nohup: [],
	setsid: [],
};

const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish"]);

export const isShell = (name: string): boolean => SHELLS.has(name);

/** Every program `text` runs, each wrapper included beside what it wraps. */
export function runsOf(text: string): Run[] {
	return commandsOf(sourceOf(text)).flatMap((command) => runsOfCommand(command));
}

function runsOfCommand(command: Command): Run[] {
	const first = command.words.findIndex(({ text }) => !RESERVED.has(text) && !ASSIGNMENT.test(text));

	return first === -1 ? [] : unwrapped(command.words.slice(first), command);
}

function unwrapped(words: readonly Word[], command: Command): Run[] {
	const [program, ...args] = words;

	if (program === undefined) {
		return [];
	}

	const name = program.text.slice(program.text.lastIndexOf("/") + 1);
	const run: Run = { name, args, program, command };

	return [run, ...within(run)];
}

/** What `run` runs itself. */
function within(run: Run): Run[] {
	const { name, args, command } = run;
	const valued = WRAPPERS[name];

	if (valued !== undefined) {
		return unwrapped(wrapped(name, args, valued), command);
	}

	if (isShell(name)) {
		return scripts(run).flatMap(parsed);
	}

	if (name === "eval") {
		return parsed(joined(args));
	}

	if (name === "ssh") {
		const host = afterOptions(args, ["-p", "-i", "-l", "-o", "-F", "-J", "-L", "-R", "-D", "-b", "-c", "-W"]);

		return parsed(joined(host.slice(1)));
	}

	if (name === "find") {
		const at = args.findIndex(({ text }) => /^-(?:exec|execdir|ok|okdir)$/.test(text));

		return at === -1 ? [] : unwrapped(args.slice(at + 1), command);
	}

	return [];
}

const parsed = (source: Source): Run[] => commandsOf(source).flatMap((command) => runsOfCommand(command));

/** The scripts a shell is given: after `-c`, on its input, or echoed into it. */
function scripts({ args, command }: Run): Source[] {
	const at = args.findIndex(({ text }) => /^-[a-z]*c$/i.test(text));
	const inline = at === -1 ? undefined : args[at + 1];
	const echoed = command.from?.words;
	const echo = /^(?:echo|printf)$/.test(echoed?.[0]?.text ?? "") ? (echoed?.slice(1) ?? []) : [];

	return [inline, command.input, ...echo].filter((source) => source !== undefined);
}

function wrapped(name: string, args: readonly Word[], valued: readonly string[]): readonly Word[] {
	const rest = afterOptions(args, valued);

	if (name === "timeout") {
		return rest.slice(1);
	}

	const command = rest.findIndex(({ text }) => !ASSIGNMENT.test(text));

	return command === -1 ? [] : rest.slice(command);
}

/** `args` past the leading options, `valued` naming those that take the next word. */
export function afterOptions(args: readonly Word[], valued: readonly string[]): readonly Word[] {
	let at = 0;

	while (args[at]?.text.startsWith("-") === true) {
		const option = args[at]?.text ?? "";
		at += 1;

		if (option === "--") {
			break;
		}

		at += valued.includes(option) ? 1 : 0;
	}

	return args.slice(at);
}

/** `words` as one line, as a shell given them runs it. */
export function joined(words: readonly Word[]): Source {
	return {
		text: words.map(({ text }) => text).join(" "),
		at: words.flatMap(({ at, end }, index) => (index === words.length - 1 ? [...at] : [...at, end])),
	};
}
