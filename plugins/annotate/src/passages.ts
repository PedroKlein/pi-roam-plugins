// Passages of the transcript on the page: the one a person selects, and the saved ones found again to paint them.
// Offsets count the characters of every text node of a message's body, so a repeated phrase stays told apart.
import type { Author, Passage } from "./note.ts";

const ANSWER = "[data-transcript-answer] [data-transcript-markdown]";
const MESSAGE = "[data-transcript-user]";
const BODY = `${ANSWER}, ${MESSAGE}`;
const ROW = "[data-row-key]";
const BLOCK = "p, li, h1, h2, h3, h4, h5, h6, blockquote, td, th, pre";
// NodeFilter.SHOW_TEXT, a constant of the DOM spec.
const NODE_FILTER_SHOW_TEXT = 4;

/** A passage a person selected, and its range on the page. */
export interface Picked {
	readonly passage: Passage;
	readonly range: Range;
}

/**
 * Calls `pick` each time a person ends a selection inside one message of the transcript in `scope`: an agent's answer,
 * their own message or someone else's. Answers the stop.
 */
export function watchPassages(scope: HTMLElement, pick: (picked: Picked) => void): () => void {
	const document = scope.ownerDocument;
	let selecting = false;

	const down = (event: PointerEvent) => {
		selecting = (elementOf(event.target as Node | null)?.closest(BODY) ?? null) !== null;
	};

	const up = () => {
		if (!selecting) {
			return;
		}

		selecting = false;
		const picked = pickedIn(scope);
		if (picked !== undefined) {
			pick(picked);
		}
	};

	scope.addEventListener("pointerdown", down, true);
	document.addEventListener("pointerup", up, true);

	return () => {
		scope.removeEventListener("pointerdown", down, true);
		document.removeEventListener("pointerup", up, true);
	};
}

/** The ranges of `passage` on the page in `scope`, or `undefined` while its message isn't shown or its words changed. */
export function rangesOf(scope: HTMLElement, passage: Passage): Range[] | undefined {
	const row = escapeAttribute(passage.row);
	const body = bodyOf(scope.querySelector(`[data-row-key="${row}"], [data-scroll-anchor="${row}"]`));
	if (body === undefined) {
		return undefined;
	}

	const document = scope.ownerDocument;
	const walker = document.createTreeWalker(body, NODE_FILTER_SHOW_TEXT);
	const ranges: Range[] = [];
	let offset = 0;
	for (let node = walker.nextNode(); node !== null && offset < passage.end; node = walker.nextNode()) {
		const length = node.nodeValue?.length ?? 0;
		const start = Math.max(0, passage.start - offset);
		const end = Math.min(length, passage.end - offset);
		if (start < end) {
			const range = document.createRange();
			range.setStart(node, start);
			range.setEnd(node, end);
			ranges.push(range);
		}

		offset += length;
	}

	return ranges.map(String).join("") === passage.quote ? ranges : undefined;
}

function pickedIn(scope: HTMLElement): Picked | undefined {
	const document = scope.ownerDocument;
	const selection = document.getSelection();
	if (selection?.rangeCount !== 1 || selection.isCollapsed) {
		return undefined;
	}

	const picked = pickRange(scope, selection.getRangeAt(0));
	const words = selection.toString().trim();

	return picked === undefined || words === "" || words === picked.passage.quote
		? picked
		: { ...picked, passage: { ...picked.passage, words } };
}

/** The passage `range` covers, when it lies inside one message of the transcript in `scope` and holds words. */
export function pickRange(scope: HTMLElement, range: Range, code = false): Picked | undefined {
	const document = scope.ownerDocument;
	const body = elementOf(range.commonAncestorContainer)?.closest(BODY) ?? undefined;
	const rowKeys = body?.closest<HTMLElement>(ROW)?.dataset;
	const row = rowKeys?.["scrollAnchor"] ?? rowKeys?.["rowKey"];
	if (body === undefined || row === undefined || !scope.contains(body)) {
		return undefined;
	}

	const quote = range.toString();
	if (quote.trim() === "") {
		return undefined;
	}

	const before = document.createRange();
	before.selectNodeContents(body);
	before.setEnd(range.startContainer, range.startOffset);
	const start = before.toString().length;
	const around = code || !repeats(body.textContent, quote) ? undefined : sentenceAround(range);

	return {
		passage: {
			row,
			start,
			end: start + quote.length,
			quote,
			author: authorOf(body),
			...(around === undefined ? {} : { around }),
			...(code ? { code } : {}),
		},
		range: range.cloneRange(),
	};
}

function repeats(text: string, words: string): boolean {
	return text.includes(words, text.indexOf(words) + 1);
}

/** What stands before and after `range` in its sentence, or in its row for a table cell; nothing where it is all. */
function sentenceAround(range: Range): Passage["around"] {
	const block = elementOf(range.commonAncestorContainer)?.closest(BLOCK) ?? undefined;
	if (block === undefined || block.matches("pre")) {
		return undefined;
	}

	const rest = block.ownerDocument.createRange();
	rest.selectNodeContents(block);
	rest.setEnd(range.startContainer, range.startOffset);
	const head = rest.toString();
	rest.selectNodeContents(block);
	const nested = block.querySelector(":scope > ul, :scope > ol");
	if (nested !== null) {
		rest.setEndBefore(nested);
	}

	rest.setStart(range.endContainer, range.endOffset);
	const tail = rest.toString();

	const row = block.matches("td, th") ? block.parentElement : null;
	const around = row === null ? sentence(head, range.toString(), tail) : rowAround(row, block, head, tail);

	return around.before === "" && around.after === "" ? undefined : around;
}

function sentence(head: string, words: string, tail: string): { before: string; after: string } {
	const end = head.length + words.length;
	let before = "";
	let after = "";
	for (const { segment, index } of new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(
		head + words + tail,
	)) {
		if (index <= head.length) {
			before = head.slice(index);
		}

		if (index < end) {
			after = tail.slice(0, Math.max(0, index + segment.length - end));
		}
	}

	return { before: before.trimStart(), after: after.trimEnd() };
}

function rowAround(row: Element, cell: Element, head: string, tail: string): { before: string; after: string } {
	const cells = [...row.children];
	const at = cells.indexOf(cell);
	const text = (each: Element) => each.textContent.trim();

	return {
		before: [...cells.slice(0, at).map(text), head].join(" | "),
		after: [tail, ...cells.slice(at + 1).map(text)].join(" | "),
	};
}

/** The element `node` is, or the one it lies in. */
export function elementOf(node: Node | null): Element | undefined {
	if (node === null) {
		return undefined;
	}

	return node.nodeType === node.ELEMENT_NODE ? (node as Element) : (node.parentElement ?? undefined);
}

function bodyOf(row: Element | null): Element | undefined {
	return row?.querySelector(MESSAGE) ?? row?.querySelector(ANSWER) ?? undefined;
}

function authorOf(body: Element): Author {
	const message = body.closest<HTMLElement>(MESSAGE);
	if (message === null) {
		return { kind: "agent" };
	}

	if (message.dataset["transcriptUser"] === "own") {
		return { kind: "me" };
	}

	return { kind: "other", name: message.querySelector("[data-transcript-sender]")?.textContent.trim() ?? "" };
}

function escapeAttribute(value: string): string {
	return value.replace(/["\\]/g, "\\$&");
}

/**
 * Paints `passages` in `scope` with the page's highlight named `name`, again whenever the transcript's rows change (a
 * row paged in after the notes loaded). Answers the removal of its paint. Nothing where the browser has no highlights.
 */
export function paintPassages(scope: HTMLElement, name: string, passages: readonly Passage[]): () => void {
	const view = scope.ownerDocument.defaultView;
	if (view === null || passages.length === 0 || !("highlights" in view.CSS)) {
		return () => undefined;
	}

	const highlight = view.CSS.highlights.get(name) ?? new view.Highlight();
	view.CSS.highlights.set(name, highlight);
	let painted: Range[] = [];

	const paint = () => {
		for (const range of painted) {
			highlight.delete(range);
		}

		painted = passages.flatMap((passage) => rangesOf(scope, passage) ?? []);
		for (const range of painted) {
			highlight.add(range);
		}
	};

	paint();
	const observer = new view.MutationObserver(paint);
	observer.observe(scope, { childList: true, subtree: true, characterData: true });

	return () => {
		observer.disconnect();
		for (const range of painted) {
			highlight.delete(range);
		}

		if (highlight.size === 0) {
			view.CSS.highlights.delete(name);
		}
	};
}

/** The saved passage drawn at the point (`x`, `y`) of the page in `scope`, the shortest where several overlap. */
export function passageAt<P extends Passage>(
	scope: HTMLElement,
	passages: readonly P[],
	x: number,
	y: number,
): P | undefined {
	let found: P | undefined;
	for (const passage of passages) {
		const hit = rangesOf(scope, passage)?.some((range) =>
			[...range.getClientRects()].some((box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom),
		);

		if (hit === true && (found === undefined || passage.quote.length < found.quote.length)) {
			found = passage;
		}
	}

	return found;
}
