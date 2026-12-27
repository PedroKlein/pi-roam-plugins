// Numbers that an agent wrote without their link, such as `[1]`: they become links to their source, as `cite` gave them.
import type { Source } from "../contract.ts";

const NUMBERS = /\[(\d{1,6}(?:\s*,\s*\d{1,6})*)\]/g;

/**
 * Links the numbers of `sources` in the text inside `answers`, a selector, now and as `root` changes. The result takes
 * the links back. React keeps the text nodes it made, so each stays where it is, cut before its first number.
 */
export function linkBareNumbers(root: HTMLElement, answers: string, sources: readonly Source[]): () => void {
	const urls = new Map(sources.flatMap(({ number, url }) => (number === undefined ? [] : [[String(number), url]])));

	if (urls.size === 0) {
		return () => undefined;
	}

	const cut = new Map<Text, { readonly whole: string; readonly start: string; readonly rest: readonly ChildNode[] }>();

	const uncut = (text: Text): void => {
		const { whole, start, rest } = cut.get(text) ?? { whole: "", start: undefined, rest: [] };
		cut.delete(text);

		for (const node of rest) {
			node.remove();
		}

		if (text.data === start) {
			text.data = whole;
		}
	};

	const link = (): void => {
		for (const [text, { start }] of [...cut]) {
			if (!text.isConnected || text.data !== start) {
				uncut(text);
			}
		}

		for (const answer of root.querySelectorAll(answers)) {
			for (const text of textsIn(answer)) {
				const whole = text.data;
				const [start = "", ...rest] = linked(whole, urls);

				if (typeof start === "string" && rest.length > 0) {
					const nodes = rest.map((part) => (typeof part === "string" ? document.createTextNode(part) : part));
					text.data = start;
					text.after(...nodes);
					cut.set(text, { whole, start, rest: nodes });
				}
			}
		}

		observer.takeRecords();
	};

	const observer = new MutationObserver(link);
	link();
	observer.observe(root, { childList: true, subtree: true, characterData: true });

	return () => {
		observer.disconnect();

		for (const text of [...cut.keys()]) {
			uncut(text);
		}
	};
}

function textsIn(answer: Element): Text[] {
	const walker = document.createTreeWalker(answer, NodeFilter.SHOW_TEXT);
	const texts: Text[] = [];

	while (walker.nextNode()) {
		const text = walker.currentNode as Text;

		if (text.data.includes("[") && text.parentElement?.closest("a, code, pre") === null) {
			texts.push(text);
		}
	}

	return texts;
}

/** `text` in parts, its numbers being links; it starts with words, perhaps none. */
function linked(text: string, urls: ReadonlyMap<string, string>): (string | HTMLAnchorElement)[] {
	const parts: (string | HTMLAnchorElement)[] = [];
	let end = 0;

	for (const match of text.matchAll(NUMBERS)) {
		const numbers = (match[1] ?? "").split(",").map((number) => number.trim());

		if (numbers.every((number) => urls.has(number))) {
			parts.push(text.slice(end, match.index), ...numbers.map((number) => linkTo(number, urls.get(number) ?? "")));
			end = match.index + match[0].length;
		}
	}

	return [...parts, text.slice(end)];
}

function linkTo(number: string, url: string): HTMLAnchorElement {
	const link = document.createElement("a");
	link.href = url;
	link.target = "_blank";
	link.rel = "noreferrer";
	link.textContent = number;

	return link;
}
