// The browser's picture, and the person's input on it while they drive: mouse, wheel, touch, keys and pasted text.
import { Text } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type JSX,
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
	type TouchEvent,
	useEffect,
	useRef,
	type WheelEvent,
} from "react";
import { messages } from "../messages.ts";
import { arrivesAsText, type LiveView } from "./live-view.ts";
import styles from "./pane.module.css";

const MIN_WIDTH = 640;
const FIT_AFTER_MS = 400;

interface Point {
	readonly clientX: number;
	readonly clientY: number;
}

export interface Size {
	readonly width: number;
	readonly height: number;
}

/** The live picture `frame`; `onShape` hears the size the view asks of the browser's window. */
export function Screen({
	live,
	frame,
	driving,
	onShape,
	children,
}: {
	readonly live: LiveView;
	readonly frame: string | undefined;
	readonly driving: boolean;
	readonly onShape: (size: Size) => void;
	readonly children: ReactNode;
}): JSX.Element {
	const { t } = useMessages(messages);
	const view = useRef<HTMLDivElement>(null);
	const keys = useRef<HTMLTextAreaElement>(null);
	const finger = useRef<Point>(undefined);
	const shown = frame !== undefined;
	const shape = useRef(onShape);

	useEffect(() => {
		shape.current = onShape;
	}, [onShape]);

	// The browser's window takes the view's shape, at least `MIN_WIDTH` wide so sites keep their desktop layout; asked
	// again once the view stops changing size. Only with a picture: sizing a browser that doesn't run starts it.
	useEffect(() => {
		const box = view.current;

		if (box === null || !shown) {
			return undefined;
		}

		let timer: ReturnType<typeof setTimeout> | undefined;
		let asked = "";

		const observer = new ResizeObserver(([entry]) => {
			clearTimeout(timer);

			timer = setTimeout(() => {
				const size = fitOf(entry?.contentRect);

				if (size !== undefined && `${String(size.width)}x${String(size.height)}` !== asked) {
					asked = `${String(size.width)}x${String(size.height)}`;
					shape.current(size);
				}
			}, FIT_AFTER_MS);
		});

		observer.observe(box);

		return () => {
			clearTimeout(timer);
			observer.disconnect();
		};
	}, [shown]);

	const send = (eventType: string, at: Point, extra: object) => {
		const picture = view.current?.querySelector("img");

		if (driving && picture) {
			live.mouse(eventType, at, picture, extra);
		}
	};

	const mouse = (eventType: string, event: MouseEvent<HTMLDivElement>) => {
		if (driving && eventType === "mousePressed") {
			event.preventDefault();
			keys.current?.focus();
		}

		send(eventType, event, { button: buttonOf(event.button), clickCount: Math.max(1, event.detail) });
	};

	const key = (eventType: "keyDown" | "keyUp") => (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (driving && !arrivesAsText(event)) {
			event.preventDefault();
			live.key(eventType, event);
		}
	};

	// A finger's drag scrolls the page; its tap arrives as a click.
	const touch = (event: TouchEvent<HTMLDivElement>) => {
		const now = event.touches[0];
		const before = finger.current;
		finger.current = now === undefined ? undefined : { clientX: now.clientX, clientY: now.clientY };

		if (event.type === "touchmove" && now !== undefined && before !== undefined) {
			send("mouseWheel", now, { deltaX: before.clientX - now.clientX, deltaY: before.clientY - now.clientY });
		}
	};

	const typed = (field: HTMLTextAreaElement) => {
		live.text(field.value);
		field.value = "";
	};

	return (
		<div
			aria-label={t("pane")}
			className={styles["view"]}
			data-driving={driving ? "" : undefined}
			onMouseDown={(event) => {
				mouse("mousePressed", event);
			}}
			onMouseMove={(event) => {
				send("mouseMoved", event, event.buttons === 0 ? { button: "none" } : { button: heldOf(event.buttons) });
			}}
			onMouseUp={(event) => {
				mouse("mouseReleased", event);
			}}
			onTouchEnd={touch}
			onTouchMove={touch}
			onTouchStart={touch}
			onWheel={(event: WheelEvent<HTMLDivElement>) => {
				send("mouseWheel", event, { deltaX: event.deltaX, deltaY: event.deltaY });
			}}
			ref={view}
			role="application"
		>
			{/* The keys go to a field, as the page sends keys outside one to the composer. */}
			<textarea
				aria-label={t("keys")}
				className={styles["keys"]}
				disabled={!driving}
				onCompositionEnd={(event) => {
					typed(event.currentTarget);
				}}
				onInput={(event) => {
					if (!event.nativeEvent.isComposing) {
						typed(event.currentTarget);
					}
				}}
				onKeyDown={key("keyDown")}
				onKeyUp={key("keyUp")}
				ref={keys}
			/>
			{frame === undefined ? (
				<Text className={styles["faded"]}>{t("connecting")}</Text>
			) : (
				<img alt="" className={styles["frame"]} draggable={false} src={frame} />
			)}
			{children}
		</div>
	);
}

/** The browser window's size for a view of `box`'s shape: at least `MIN_WIDTH` wide; none for a box with no size. */
function fitOf(box: DOMRectReadOnly | undefined): Size | undefined {
	if (box === undefined || box.width < 50 || box.height < 50) {
		return undefined;
	}

	const width = Math.min(2560, Math.max(MIN_WIDTH, Math.round(box.width)));

	return { width, height: Math.min(2560, Math.max(240, Math.round((width * box.height) / box.width))) };
}

function buttonOf(button: number): string {
	switch (button) {
		case 1:
			return "middle";
		case 2:
			return "right";
		default:
			return "left";
	}
}

/** The button held during a move, from its bit set. */
function heldOf(buttons: number): string {
	if (buttons === 2) {
		return "right";
	}

	return buttons === 4 ? "middle" : "left";
}
