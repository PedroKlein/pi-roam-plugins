// Pinpoint: while it is on, the block under the pointer is the target and a click picks it, so a whole paragraph,
// list item or code block gets a note without a drag. With keys on, j/k (or the arrows) move the target from block to
// block, Enter picks it and Escape ends Pinpoint.
import { blockAt, blocksIn, pickBlock } from "./blocks.ts";
import type { Picked } from "./passages.ts";

/** How Pinpoint runs: whether keys steer it, and where the pointer is as it starts. */
export interface PinpointOptions {
	readonly keys: boolean;
	readonly at?: Node;
}

/** What Pinpoint tells: the target changed, a block was picked, Escape ended it. */
export interface PinpointEvents {
	readonly target: (block: Element | undefined) => void;
	readonly pick: (picked: Picked, block: Element) => void;
	readonly exit: () => void;
}

/** Runs Pinpoint over the messages in `scope` until the answered stop. */
export function pinpoint(scope: HTMLElement, options: PinpointOptions, events: PinpointEvents): () => void {
	const document = scope.ownerDocument;
	let current: Element | undefined;

	const target = (block: Element | undefined) => {
		if (block !== current) {
			current = block;
			events.target(block);
		}
	};

	const pick = (block: Element) => {
		const picked = pickBlock(scope, block);
		if (picked !== undefined) {
			events.pick(picked, block);
		}
	};

	const move = (event: PointerEvent) => {
		target(blockAt(scope, event.target as Node | null));
	};

	const down = (event: PointerEvent) => {
		if (blockAt(scope, event.target as Node | null) !== undefined) {
			event.preventDefault();
		}
	};

	const click = (event: MouseEvent) => {
		const block = blockAt(scope, event.target as Node | null);
		if (block !== undefined) {
			event.preventDefault();
			event.stopPropagation();
			target(block);
			pick(block);
		}
	};

	const step = (by: 1 | -1) => {
		const blocks = blocksIn(scope);
		const at = current === undefined ? -1 : blocks.indexOf(current);
		const next = at === -1 ? blocks.at(-1) : blocks[Math.min(Math.max(at + by, 0), blocks.length - 1)];
		next?.scrollIntoView({ block: "nearest" });
		target(next);
	};

	const key = (event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.altKey || isField(event.target)) {
			return;
		}

		switch (event.key) {
			case "j":
			case "ArrowDown":
				step(1);
				break;
			case "k":
			case "ArrowUp":
				step(-1);
				break;
			case "Enter":
				if (current !== undefined) {
					pick(current);
				}

				break;
			case "Escape":
				events.exit();
				break;
			default:
				return;
		}

		event.preventDefault();
		event.stopPropagation();
	};

	const cursor = scope.style.cursor;
	scope.style.cursor = "crosshair";
	target(blockAt(scope, options.at ?? null));
	scope.addEventListener("pointermove", move, true);
	scope.addEventListener("pointerdown", down, true);
	scope.addEventListener("click", click, true);
	if (options.keys) {
		document.addEventListener("keydown", key, true);
	}

	return () => {
		scope.removeEventListener("pointermove", move, true);
		scope.removeEventListener("pointerdown", down, true);
		scope.removeEventListener("click", click, true);
		document.removeEventListener("keydown", key, true);
		scope.style.cursor = cursor;
	};
}

function isField(target: EventTarget | null): boolean {
	return (
		target instanceof Element &&
		target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']") !== null
	);
}
