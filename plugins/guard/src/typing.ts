// What an agent's keys amount to in a terminal: the line being typed there, and the lines Enter sent off. A shell sees
// one line however many calls typed it, so the gate has to as well.

/** The line being typed, on both sides of its cursor. */
export interface Line {
	readonly before: string;
	readonly after: string;
}

export const EMPTY: Line = { before: "", after: "" };

const EDITS: Readonly<Record<string, (line: Line) => Line>> = {
	Space: ({ before, after }) => ({ before: `${before} `, after }),
	BSpace: ({ before, after }) => ({ before: before.slice(0, -1), after }),
	DC: ({ before, after }) => ({ before, after: after.slice(1) }),
	Left: ({ before, after }) => ({ before: before.slice(0, -1), after: before.slice(-1) + after }),
	Right: ({ before, after }) => ({ before: before + after.slice(0, 1), after: after.slice(1) }),
	Home: ({ before, after }) => ({ before: "", after: before + after }),
	End: ({ before, after }) => ({ before: before + after, after: "" }),
	"C-c": () => EMPTY,
	"C-u": ({ after }) => ({ before: "", after }),
	"C-k": ({ before }) => ({ before, after: "" }),
	"C-w": ({ before, after }) => ({ before: before.replace(/\S*\s*$/, ""), after }),
};

const SAME: Readonly<Record<string, string>> = {
	"C-h": "BSpace",
	"C-d": "DC",
	Delete: "DC",
	"C-b": "Left",
	"C-f": "Right",
	"C-a": "Home",
	"C-e": "End",
};

const ENTER = /^(?:Enter|C-m|C-j|C-o)$/;

const OTHER_KEY =
	/^(?:[CMS]-.+|\^.|Escape|B?Tab|Up|Down|Page(?:Up|Down)|Pg(?:Up|Dn)|[PN]Page|IC|Insert|F(?:[1-9]|1[0-2]))$/;

/** `line` after `keys` (tmux key names, or text), and what Enter sent off on the way. */
export function typed(line: Line, keys: readonly string[]): { readonly sent: string; readonly line: Line } {
	let sent = "";
	let now = line;

	const enter = (): void => {
		sent += `${now.before}${now.after}\n`;
		now = EMPTY;
	};

	for (const key of keys) {
		const name = key.replace(/^\^(.)$/, (_, letter: string) => `C-${letter.toLowerCase()}`);
		const edit = EDITS[SAME[name] ?? name];

		if (ENTER.test(name)) {
			enter();
		} else if (edit !== undefined) {
			now = edit(now);
		} else if (!OTHER_KEY.test(name)) {
			for (const [index, text] of key.split(/\r\n|\r|\n/).entries()) {
				if (index > 0) {
					enter();
				}

				now = { before: now.before + text, after: now.after };
			}
		}
	}

	return { sent, line: now };
}
