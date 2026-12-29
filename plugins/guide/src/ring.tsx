// A ring around the control a stop is about, with a few words beside it. It only points: presses go through it.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { messages } from "../messages.ts";
import styles from "./guide.module.css";
import type { Point, Side } from "./stops.ts";

interface Box {
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

interface Marked {
	readonly point: Point;
	readonly box: Box;
}

const AROUND = 5;
const LABEL_ROOM = 160;
/** How often it is brought into sight, as the chat itself scrolls too. After that, scrolling is the person's. */
const TRIES = 60;

export function Ring({ points }: { readonly points: readonly Point[] }): ReactNode {
	const { t } = useMessages(messages);
	const marked = useMarked(points);

	if (marked === undefined) {
		return null;
	}

	const { point, box } = marked;

	return createPortal(
		<div className={styles["ring"]} data-guide-ring={point.say} data-side={sideOf(point.side, box)} style={box}>
			<span className={styles["ringLabel"]}>{t(point.say)}</span>
		</div>,
		document.body,
	);
}

/** Labels at the side need room there: on a phone they go above. */
function sideOf(side: Side, { left, width }: Box): Side {
	const isTight =
		(side === "left" && left < LABEL_ROOM) || (side === "right" && window.innerWidth - left - width < LABEL_ROOM);

	return isTight ? "above" : side;
}

/** The first of `points` that a person can see, followed as the page moves: nothing tells when another plugin's does. */
function useMarked(points: readonly Point[]): Marked | undefined {
	const [marked, setMarked] = useState<Marked>();

	useEffect(() => {
		let sought: Element | undefined;
		let tries = 0;
		let frame = 0;

		const look = () => {
			frame = requestAnimationFrame(look);
			const found = points.map((point) => ({ point, element: elementAt(point.at) })).find(({ element }) => element);

			if (found?.element === undefined) {
				setMarked(undefined);

				return;
			}

			const { point, element } = found;

			if (sought !== element) {
				sought = element;
				tries = TRIES;
			}

			const { left, top, width, height } = element.getBoundingClientRect();

			if (!isUncovered(element, left + width / 2, top + height / 2)) {
				if (tries > 0) {
					tries -= 1;
					// The chat at its end undoes a scroll to where its last one came from, so two places take turns.
					element.scrollIntoView({ block: tries % 2 === 0 ? "nearest" : "center", inline: "nearest" });
				}

				setMarked(undefined);

				return;
			}

			tries = 0;

			const box = {
				left: left - AROUND,
				top: top - AROUND,
				width: width + 2 * AROUND,
				height: height + 2 * AROUND,
			};

			setMarked((before) => (before?.point === point && isSame(before.box, box) ? before : { point, box }));
		};

		look();

		return () => {
			cancelAnimationFrame(frame);
		};
	}, [points]);

	return marked;
}

const elementAt = (selector: string): Element | undefined =>
	[...document.querySelectorAll(selector)].find((element) => element.checkVisibility());

function isUncovered(element: Element, x: number, y: number): boolean {
	const top = document.elementFromPoint(x, y);

	return top !== null && (element.contains(top) || top.contains(element));
}

const isSame = (a: Box, b: Box): boolean =>
	a.left === b.left && a.top === b.top && a.width === b.width && a.height === b.height;
