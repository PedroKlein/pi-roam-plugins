// Every slide on a page of its own, for the browser to print or keep as a PDF. Chrome runs sandboxed frames in a process
// of their own, and a page that prints leaves those empty. So the slides go into one frame, and that prints itself.
import { type ReactNode, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Drawing, Frame, type FrameHandle } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { SLIDE } from "../contract.ts";
import styles from "./print.module.css";
import { type HeldDeck, Paper } from "./slide-frame.tsx";

const PAGES_CSS = `
@page{size:${String(SLIDE.w)}px ${String(SLIDE.h)}px;margin:0}
html,body{margin:0;background:none}
iframe{display:block;width:${String(SLIDE.w)}px;height:${String(SLIDE.h)}px;border:0;break-inside:avoid;break-after:page}
iframe:last-child{break-after:auto}
`;

/** Prints the deck once every slide is drawn. */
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
	const frames = useRef(new Map<string, FrameHandle>());
	const drawn = useRef(new Set<string>());
	const isGathered = useRef(false);
	const isPrinted = useRef(false);
	const pages = useRef<FrameHandle>(null);
	const [drawing, setDrawing] = useState<Drawing>();

	const gather = async (): Promise<void> => {
		const stills = await Promise.all(slides.map(async ({ id }) => frames.current.get(id)?.still() ?? ""));
		setDrawing({ html: stills.map(framed).join(""), css: PAGES_CSS, scheme: "light", faults: [] });
	};

	const print = async (): Promise<void> => {
		// The browser names the PDF after the page.
		const { title } = document;
		document.title = held.data.name;
		await pages.current?.print();
		document.title = title;
		onDone();
	};

	return createPortal(
		<div aria-hidden="true" className={styles["print"]} data-print="">
			{drawing === undefined ? (
				slides.map((slide) => (
					<Paper
						held={held}
						isOther={isOther}
						key={slide.id}
						onDrawn={() => {
							drawn.current.add(slide.id);

							if (!isGathered.current && slides.every(({ id }) => drawn.current.has(id))) {
								isGathered.current = true;
								void gather();
							}
						}}
						ref={(frame) => {
							if (frame === null) {
								frames.current.delete(slide.id);
							} else {
								frames.current.set(slide.id, frame);
							}
						}}
						slide={slide}
						style={style}
						width={SLIDE.w}
					/>
				))
			) : (
				<div className={styles["pages"]}>
					<Frame
						canPrint
						load={async () => Promise.resolve(drawing)}
						onDrawn={() => {
							if (!isPrinted.current) {
								isPrinted.current = true;
								void print();
							}
						}}
						ref={pages}
						style={style}
						title={held.data.name}
						version="pages"
					/>
				</div>
			)}
		</div>,
		document.body,
	);
}

function framed(html: string): string {
	return `<iframe srcdoc="${html.replaceAll("&", "&amp;").replaceAll('"', "&quot;")}"></iframe>`;
}
