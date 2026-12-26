// Blocks of the transcript's messages, for Pinpoint: the headings, paragraphs, list items, code blocks and table cells
// of an answer, the paragraphs of a person's message. A block holding other blocks gives way to them, but a list item
// keeps its own words above a nested list.
import { elementOf, type Picked, pickRange } from "./passages.ts";

const KINDS = "h1, h2, h3, h4, h5, h6, p, li, blockquote, [data-code-snippet], th, td";
const INNER = "h1, h2, h3, h4, h5, h6, p, blockquote, [data-code-snippet], th, td";
const MESSAGE = "[data-transcript-answer] [data-transcript-markdown], [data-transcript-user]";
const CODE = "[data-code-snippet]";

/** The blocks of the messages in `scope`, in the order they read. */
export function blocksIn(scope: HTMLElement): Element[] {
	return [...scope.querySelectorAll(KINDS)].filter((element) => isBlock(scope, element));
}

/** The block `node` lies in, if it lies in one. */
export function blockAt(scope: HTMLElement, node: Node | null): Element | undefined {
	for (let element = elementOf(node); element !== undefined && scope.contains(element); ) {
		if (element.matches(KINDS) && isBlock(scope, element)) {
			return element;
		}

		element = element.parentElement ?? undefined;
	}

	return undefined;
}

/** The passage `block` holds: its own words (a list item's without its nested list), a code block's code. */
export function pickBlock(scope: HTMLElement, block: Element): Picked | undefined {
	const code = block.matches(CODE);
	const range = scope.ownerDocument.createRange();
	range.selectNodeContents(code ? (block.querySelector("pre") ?? block) : block);
	const nested = block.matches("li") ? block.querySelector(":scope > ul, :scope > ol") : null;
	if (nested !== null) {
		range.setEndBefore(nested);
	}

	return pickRange(scope, range, code);
}

function isBlock(scope: HTMLElement, element: Element): boolean {
	const message = element.closest(MESSAGE);

	return (
		message !== null &&
		scope.contains(message) &&
		(element.parentElement?.closest(CODE) ?? null) === null &&
		element.querySelector(INNER) === null
	);
}
