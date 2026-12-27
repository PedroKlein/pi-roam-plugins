// Which command of a shell line a ban stops. It catches what an agent types, not what a script does inside.

/** Everything that may start another command, quotes too: `bash -c "git push"` holds `git push`. */
const ENDS = /[\n;&|(){}`"'<>]+|\$\(/;

const BEFORE = new Set(["sudo", "env", "command", "exec", "nohup", "time", "xargs", "then", "do", "else", "!"]);

const wordsOf = (text: string): string[] =>
	text
		.trim()
		.split(/\s+/)
		.filter((word) => word !== "");

/** The first of `bans` that stops `line`. A ban is a command's start, `*` for any text: `git push *`. */
export function bannedBy(bans: readonly string[], line: string): string | undefined {
	const joined = line.replaceAll("\\\n", " ");

	// Once with quotes ending a command, once without them: `git "push"` is one command.
	const commands = [joined, joined.replaceAll(/["']/g, "")]
		.flatMap((text) => text.split(ENDS))
		.map((part) => plain(wordsOf(part)))
		.filter((words) => words.length > 0);

	return bans.find((ban) => {
		const pattern = wordsOf(ban).map(matcher);

		return pattern.length > 0 && commands.some((words) => starts(words, pattern));
	});
}

/** A command without what stands before its name (`sudo`, `CI=1`), and its name without a folder. */
function plain(words: readonly string[]): readonly string[] {
	const from = words.findIndex((word) => !BEFORE.has(word) && !/^\w+=/.test(word));

	if (from === -1) {
		return [];
	}

	const [name = "", ...rest] = words.slice(from);

	return [name.slice(name.lastIndexOf("/") + 1), ...rest];
}

interface Matcher {
	readonly any: boolean;
	readonly test: (word: string) => boolean;
}

function matcher(word: string): Matcher {
	const text = word.split("*").map((part) => part.replaceAll(/[.+?^${}()|[\]\\]/g, "\\$&"));
	const pattern = new RegExp(`^${text.join(".*")}$`);

	return { any: word === "*", test: (each) => pattern.test(each) };
}

/** Options may stand between two words of a ban, each with a value: `git -C app push`. */
function starts(words: readonly string[], [first, ...rest]: readonly Matcher[]): boolean {
	if (first === undefined) {
		return true;
	}

	const [word, ...after] = words;

	if (first.any) {
		return starts(words, rest) || (word !== undefined && starts(after, [first, ...rest]));
	}

	if (word === undefined) {
		return false;
	}

	if (first.test(word)) {
		return starts(after, rest);
	}

	return word.startsWith("-") && (starts(after, [first, ...rest]) || starts(after.slice(1), [first, ...rest]));
}
