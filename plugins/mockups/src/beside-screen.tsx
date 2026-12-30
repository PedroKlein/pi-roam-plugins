// Where a thread stands: beside its screen, at its part's height, as large as ever however far the canvas is zoomed.
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import type { Box } from "../artifacts/web.tsx";
import { type Camera, useZoom } from "./camera.ts";
import styles from "./canvas.module.css";
import type { PlacedScreen } from "./layout.ts";

/** From the screen's edge to its popover, and from the pin up to its top, in the window's own pixels. */
const ASIDE = 42;
const ABOVE = 70;
const EDGE = 12;
const WIDTH = 336;
const HIGHEST = 520;
/** Over the tools at the canvas's foot. */
const TOOLBAR = 84;

export function BesideScreen({
	box,
	placed,
	camera,
	isSmall,
	children,
}: {
	readonly box: Box;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
	readonly isSmall: boolean;
	readonly children: ReactNode;
}): ReactNode {
	const aside = useRef<HTMLDivElement>(null);
	const zoom = useZoom(camera);
	const [size, setSize] = useState({ w: WIDTH, h: 160 });

	useLayoutEffect(() => {
		const element = aside.current;

		if (element === null) {
			return undefined;
		}

		const watch = new ResizeObserver(() => {
			setSize({ w: element.offsetWidth, h: element.offsetHeight });
		});

		watch.observe(element);

		return () => {
			watch.disconnect();
		};
	}, []);

	const { x, y, k } = camera.now();
	const window = camera.size();
	const right = x + (placed.x + placed.w) * k + ASIDE;
	const left = x + placed.x * k - size.w - ASIDE;
	const top = y + (placed.y + box.y) * k - ABOVE;
	const foot = isSmall ? EDGE : TOOLBAR;
	const isRoomRight = right + size.w + EDGE <= window.w;
	const other = left >= EDGE ? left : Math.max(EDGE, window.w - size.w - EDGE);

	const at = {
		x: isRoomRight ? right : other,
		y: Math.max(EDGE, Math.min(top, window.h - size.h - foot)),
	};

	return (
		<div
			className={styles["aside"]}
			ref={aside}
			style={{
				left: (at.x - x) / zoom - placed.x,
				top: (at.y - y) / zoom - placed.y,
				inlineSize: Math.min(WIDTH, window.w - 2 * EDGE),
				maxBlockSize: Math.min(HIGHEST, window.h - EDGE - foot),
			}}
		>
			{children}
		</div>
	);
}
