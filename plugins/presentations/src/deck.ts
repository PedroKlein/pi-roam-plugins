// Where one is in a deck, and what moves one through it.
import { useEffect, useEffectEvent, useState } from "react";
import { SLIDE, type Slide } from "../contract.ts";

export interface At {
	readonly slides: readonly Slide[];
	/** The place of the slide shown, from 0; there is one unless the deck is empty. */
	readonly at: number;
	readonly slide: Slide | undefined;
	readonly go: (slide: string) => void;
	readonly step: (by: number) => void;
}

export function placeIn(slides: readonly Slide[], chosen: string | undefined, go: (slide: string) => void): At {
	const at = Math.max(
		0,
		slides.findIndex(({ id }) => id === chosen),
	);

	return {
		slides,
		at,
		slide: slides[at],
		go,
		step: (by) => {
			const next = slides[at + by];

			if (next !== undefined) {
				go(next.id);
			}
		},
	};
}

const BY: Readonly<Record<string, number>> = { ArrowRight: 1, PageDown: 1, " ": 1, ArrowLeft: -1, PageUp: -1 };

/** Moves with the arrow keys, a presenter's remote, and with the space bar where nothing is pressed by it. */
export function useKeys(step: (by: number) => void, isOn = true): void {
	const press = useEffectEvent((event: KeyboardEvent) => {
		const by = BY[event.key];
		const on = event.target instanceof Element ? event.target : document.body;
		const isTyping = on.closest("input, textarea, select, [contenteditable], [role=tab], [role=separator]") !== null;
		const isPressing = event.key === " " && on.closest("button, a") !== null;

		if (isOn && by !== undefined && !isTyping && !isPressing) {
			event.preventDefault();
			step(by);
		}
	});

	useEffect(() => {
		const listen = (event: KeyboardEvent): void => {
			press(event);
		};

		// Ahead of the window's own dialog, which keeps the arrow keys to itself.
		window.addEventListener("keydown", listen, true);

		return () => {
			window.removeEventListener("keydown", listen, true);
		};
	}, []);
}

export interface Room {
	readonly w: number;
	readonly h: number;
}

interface Measured extends Room {
	readonly element: HTMLElement | null;
	readonly ref: (element: HTMLElement | null) => void;
}

/** How large an element is now. It may come later than the component that asks: `ref` hears of it. */
export function useSize(): Measured {
	const [element, ref] = useState<HTMLElement | null>(null);
	const [size, setSize] = useState<Room>({ w: 0, h: 0 });

	useEffect(() => {
		if (element === null) {
			return undefined;
		}

		const watch = new ResizeObserver(([entry]) => {
			setSize({ w: entry?.contentRect.width ?? 0, h: entry?.contentRect.height ?? 0 });
		});

		watch.observe(element);

		return () => {
			watch.disconnect();
		};
	}, [element]);

	return { ...size, element, ref };
}

/** How wide a slide is that fits. */
export function widthIn({ w, h }: Room): number {
	return Math.max(0, Math.floor(Math.min(w, (h * SLIDE.w) / SLIDE.h)));
}
