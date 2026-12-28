// A reader of shell text, enough to tell what each command in it runs: quotes, separators, substitutions, redirects
// and heredocs. It expands nothing, so `$X -rf` stays `$X`.

/** A piece of text and, for each of its characters, where that character stands in the command a person reads. */
export interface Source {
	readonly text: string;
	readonly at: readonly number[];
}

export type Word = Source & {
	readonly start: number;
	readonly end: number;
	/** The commands of its `$( )`, backticks and `<( )`. */
	readonly inner: readonly Command[];
};

interface Redirect {
	readonly op: string;
	readonly target: Word;
}

export interface Command {
	readonly words: readonly Word[];
	readonly redirects: readonly Redirect[];
	/** What a heredoc or `<<<` feeds it. */
	readonly input?: Source;
	/** The command whose output it reads through a pipe. */
	readonly from?: Command;
}

interface Heredoc {
	readonly delimiter: string;
	readonly tabs: boolean;
	readonly quoted: boolean;
	readonly into: Draft;
}

interface Draft {
	words: Word[];
	redirects: Redirect[];
	input?: Source;
	from?: Command;
}

const OPERATOR = /&&|\|\||\|&|;;|[;&|()\n]/y;

const REDIRECT = /\d*(?:<<<|<<-|<<|<>|<&|>>|>\||>&|<|>)|&>>?/y;

const WORD_END = /[\s;&|()<>]/;

export const sourceOf = (text: string): Source => ({ text, at: Array.from({ length: text.length }, (_, i) => i) });

/** Every command `source` runs, those of its substitutions included. */
export function commandsOf(source: Source): Command[] {
	return new Reader(source).commands(false);
}

class Reader {
	private position = 0;
	private readonly text: string;
	private readonly at: readonly number[];
	private heredocs: Heredoc[] = [];

	constructor(source: Source) {
		this.text = source.text;
		this.at = source.at;
	}

	/** Reads commands to the end, or to the `)` that closes them when `nested`. */
	commands(nested: boolean): Command[] {
		const found: Command[] = [];
		let draft: Draft = { words: [], redirects: [] };
		let depth = 0;

		const close = (piped: boolean): void => {
			const ended: Command = draft;
			const some = draft.words.length > 0 || draft.redirects.length > 0;

			if (some) {
				found.push(ended);
			}

			draft = { words: [], redirects: [], ...(piped && some ? { from: ended } : {}) };
		};

		while (this.position < this.text.length) {
			const char = this.text[this.position] ?? "";

			if (char === " " || char === "\t" || char === "\r") {
				this.position += 1;
				continue;
			}

			if (char === "#") {
				this.position = this.lineEnd();
				continue;
			}

			if (/^<\(|^>\(/.test(this.text.slice(this.position, this.position + 2))) {
				draft.words.push(this.word(found));
				continue;
			}

			const redirect = this.match(REDIRECT);

			if (redirect !== undefined) {
				this.redirect(redirect, draft, found);
				continue;
			}

			const operator = this.match(OPERATOR);

			if (operator === undefined) {
				draft.words.push(this.word(found));
				continue;
			}

			if (operator === ")" && depth === 0 && nested) {
				break;
			}

			depth += operator === "(" ? 1 : 0;
			depth -= operator === ")" && depth > 0 ? 1 : 0;
			close(operator === "|" || operator === "|&");

			if (operator === "\n") {
				this.heredocBodies(found);
			}
		}

		close(false);

		return found;
	}

	private match(pattern: RegExp): string | undefined {
		pattern.lastIndex = this.position;
		const found = pattern.exec(this.text)?.[0];
		this.position += found?.length ?? 0;

		return found;
	}

	private lineEnd(): number {
		const end = this.text.indexOf("\n", this.position);

		return end === -1 ? this.text.length : end;
	}

	private redirect(found: string, draft: Draft, commands: Command[]): void {
		const op = found.replace(/^\d+/, "");
		this.match(/[ \t]*/y);
		const from = this.position;
		const target = this.word(commands);

		if (op === "<<" || op === "<<-") {
			const quoted = /['"\\]/.test(this.text.slice(from, this.position));
			this.heredocs.push({ delimiter: target.text, tabs: op === "<<-", quoted, into: draft });
		} else if (op === "<<<") {
			draft.input = target;
		} else {
			draft.redirects.push({ op, target });
		}
	}

	private heredocBodies(commands: Command[]): void {
		for (const { delimiter, tabs, quoted, into } of this.heredocs) {
			const start = this.position;
			let end = start;
			let closed = false;

			while (this.position < this.text.length) {
				end = this.position;
				const stop = this.lineEnd();
				const line = this.text.slice(this.position, stop);
				this.position = Math.min(stop + 1, this.text.length);

				if ((tabs ? line.replace(/^\t+/, "") : line) === delimiter) {
					closed = true;
					break;
				}

				end = this.position;
			}

			// Without its end the text may be no heredoc (`1 << 2`): it is read as commands rather than passed over.
			if (!closed) {
				this.position = start;
				continue;
			}

			into.input = this.slice(start, end);

			if (!quoted) {
				commands.push(...new Reader(into.input).substitutions());
			}
		}

		this.heredocs = [];
	}

	/** The commands substituted into text that is no command itself (a heredoc's body). */
	private substitutions(): Command[] {
		const found: Command[] = [];

		while (this.position < this.text.length) {
			if (this.text[this.position] === "\\") {
				this.position += 2;
			} else if (this.substitution(found) === undefined) {
				this.position += 1;
			}
		}

		return found;
	}

	private slice(start: number, end: number): Source {
		return { text: this.text.slice(start, end), at: this.at.slice(start, end) };
	}

	/** Reads the `$( )` or backticks standing here, adding its commands to `found`; `undefined`: none stands here. */
	private substitution(found: Command[]): Command[] | undefined {
		const two = this.text.slice(this.position, this.position + 2);

		if (two === "$(" || two === "<(" || two === ">(") {
			this.position += 2;
			const inner = this.commands(true);
			found.push(...inner);

			return inner;
		}

		if (!two.startsWith("`")) {
			return undefined;
		}

		const end = this.text.indexOf("`", this.position + 1);
		const stop = end === -1 ? this.text.length : end;
		const inner = commandsOf(this.slice(this.position + 1, stop));
		this.position = stop + 1;
		found.push(...inner);

		return inner;
	}

	private word(found: Command[]): Word {
		const start = this.position;
		const inner: Command[] = [];
		let text = "";
		const at: number[] = [];
		let quote: "'" | '"' | undefined;

		const take = (from: number, to: number): void => {
			text += this.text.slice(from, to);
			at.push(...this.at.slice(from, to));
			this.position = to;
		};

		while (this.position < this.text.length) {
			const here = this.position;
			const char = this.text[here] ?? "";

			if (quote === "'") {
				if (char === "'") {
					quote = undefined;
					this.position += 1;
				} else {
					take(here, here + 1);
				}

				continue;
			}

			if (char === '"') {
				quote = quote === undefined ? '"' : undefined;
				this.position += 1;
				continue;
			}

			if (char === "\\") {
				const next = this.text[here + 1] ?? "";
				const kept = quote === '"' && !/["\\$`\n]/.test(next);
				this.position += 1;

				if (next === "\n") {
					this.position += 1;
				} else {
					take(kept ? here : here + 1, Math.min(here + 2, this.text.length));
				}

				continue;
			}

			const outside = quote === undefined;
			const substituted = outside || !/[<>]/.test(char) ? this.substitution(found) : undefined;

			if (substituted !== undefined) {
				inner.push(...substituted);
				take(here, Math.min(this.position, this.text.length));
				continue;
			}

			if (outside && char === "'") {
				quote = "'";
				this.position += 1;
				continue;
			}

			if (outside && WORD_END.test(char)) {
				break;
			}

			take(here, here + 1);
		}

		if (this.position === start) {
			this.position += 1;
		}

		return {
			text,
			at,
			inner,
			start: this.at[start] ?? 0,
			end: (this.at[Math.min(this.position, this.text.length) - 1] ?? 0) + 1,
		};
	}
}
