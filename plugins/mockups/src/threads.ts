// Threads as they travel: only their ends to every page, some of the newest words to who opens one, and what matters to
// Pi. A link closes on more than 1 MiB, and a mockup holds hundreds of threads.
import type { Ask, Comment, Line, Said, Sent, Thread } from "../contract.ts";

const PREVIEW = 300;
const FOR_PI = 12;
/** What a page gets of a thread at once, in characters. */
const PAGE_MAX = 200_000;

export function lineOf({ id, screen, part, spot, said, resolved, heard }: Comment, asks: readonly Ask[]): Line {
	const [first] = said as [Said, ...Said[]];
	const wrote = said.filter(({ by }, at) => said.findIndex((each) => each.by.key === by.key) === at);

	return {
		id,
		screen,
		part,
		spot,
		first: preview(first),
		last: preview(said.at(-1) ?? first),
		count: said.length,
		wrote: wrote.map(({ by, at }) => ({ by, at })),
		asks: [...asks],
		resolved,
		heard,
	};
}

/** The first words of a thread and the `last` ones up to `before`, or as many of them as a page takes. */
export function threadOf({ said }: Pick<Comment, "said">, last: number, before = said.length): Thread {
	const [first] = said as [Said, ...Said[]];
	const replies = said.slice(1, before);
	const newest: Said[] = [];
	let size = 0;

	for (const each of replies.slice(-last).reverse()) {
		size += each.text.length;

		if (size > PAGE_MAX) {
			break;
		}

		newest.unshift(each);
	}

	return { first, earlier: replies.length - newest.length, last: newest };
}

export function sentOf({ id, screen, part, said }: Comment): Sent {
	return { id, screen, part, thread: threadOf({ said }, FOR_PI) };
}

function preview(said: Said): Said {
	return said.text.length <= PREVIEW ? said : { ...said, text: `${said.text.slice(0, PREVIEW)}…` };
}
