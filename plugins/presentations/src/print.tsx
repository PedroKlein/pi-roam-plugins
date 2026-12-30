// Every slide on a page of its own, for the browser to print or keep as a PDF.
import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Style } from "../artifacts/looks.ts";
import { SLIDE } from "../contract.ts";
import styles from "./print.module.css";
import { type HeldDeck, Paper } from "./slide-frame.tsx";

/** While it stands, the page prints as the deck alone. It starts the print once every slide is drawn. */
export function Print({
	held,
	style,
	isOther,
	onDone,
}: {
	readonly held: HeldDeck;
	readonly style: Style;
	readonly isOther: boolean;
	readonly onDone: () => void;
}): ReactNode {
	const { slides } = held.data;
	const drawn = useRef(new Set<string>());
	const isPrinted = useRef(false);

	useEffect(() => {
		window.addEventListener("afterprint", onDone);

		return () => {
			window.removeEventListener("afterprint", onDone);
		};
	}, [onDone]);

	return createPortal(
		<div aria-hidden="true" className={styles["print"]} data-print="">
			{slides.map((slide) => (
				<Paper
					held={held}
					isOther={isOther}
					key={slide.id}
					onDrawn={() => {
						drawn.current.add(slide.id);

						if (!isPrinted.current && slides.every(({ id }) => drawn.current.has(id))) {
							isPrinted.current = true;
							window.print();
						}
					}}
					slide={slide}
					style={style}
					width={SLIDE.w}
				/>
			))}
		</div>,
		document.body,
	);
}
