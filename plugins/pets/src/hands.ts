// What a hand does to a pet: pokes it, carries it about, or strokes it by going back and forth over it.
import { type HTMLAttributes, type PointerEvent, useRef } from "react";

/** A press that moves further than this carries the pet. */
const CARRIES = 6;
const STROKE = 10;
const STROKES = 4;
const STROKES_MS = 1600;

interface Spot {
	readonly x: number;
	readonly y: number;
}

interface Hands {
	readonly onPoke: () => void;
	readonly onStroke: () => void;
	readonly onCarry: (to: Spot) => void;
	readonly onDrop: (at: Spot) => void;
}

/** The handlers of the element that is touched. */
export function useHands({
	onPoke,
	onStroke,
	onCarry,
	onDrop,
}: Hands): Pick<
	HTMLAttributes<Element>,
	"onClick" | "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel"
> {
	const held = useRef<{ readonly from: Spot; readonly isCarried: boolean }>(undefined);
	const wasCarried = useRef(false);
	const stroke = useRef({ x: 0, way: 0, turns: [] as readonly number[] });

	const feel = (x: number, now: number) => {
		const { current } = stroke;
		const way = Math.sign(x - current.x);

		if (Math.abs(x - current.x) < STROKE) {
			return;
		}

		const turns = way === current.way ? current.turns : [...current.turns, now].filter((at) => now - at < STROKES_MS);
		stroke.current = { x, way, turns: turns.length > STROKES ? [] : turns };

		if (turns.length > STROKES) {
			onStroke();
		}
	};

	const release = ({ clientX, clientY }: PointerEvent) => {
		wasCarried.current = held.current?.isCarried === true;
		held.current = undefined;

		if (wasCarried.current) {
			onDrop({ x: clientX, y: clientY });
		}
	};

	return {
		onClick: () => {
			if (!wasCarried.current) {
				onPoke();
			}

			wasCarried.current = false;
		},
		onPointerDown: ({ currentTarget, pointerId, clientX, clientY, button }: PointerEvent) => {
			wasCarried.current = false;

			if (button === 0) {
				currentTarget.setPointerCapture(pointerId);
				held.current = { from: { x: clientX, y: clientY }, isCarried: false };
			}
		},
		onPointerMove: ({ clientX: x, clientY: y, timeStamp }: PointerEvent) => {
			const { current } = held;

			if (current === undefined) {
				feel(x, timeStamp);
			} else if (current.isCarried || Math.hypot(x - current.from.x, y - current.from.y) >= CARRIES) {
				held.current = { ...current, isCarried: true };
				onCarry({ x, y });
			}
		},
		onPointerUp: release,
		onPointerCancel: release,
	};
}
