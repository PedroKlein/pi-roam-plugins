// The browser's picture, and the person's input on it while they drive: mouse, wheel, touch, keys and pasted text. On a
// phone two fingers zoom and move the picture, and a row of buttons has the keys its keyboard lacks.
import { Button, Text } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type JSX,
	type KeyboardEvent,
	type MouseEvent,
	type ReactNode,
	type TouchEvent,
	type TouchList,
	useEffect,
	useRef,
	useState,
	useSyncExternalStore,
	type WheelEvent,
} from "react";
import type { Step } from "../contract.ts";
import { messages } from "../messages.ts";
import { arrivesAsText, type LiveView } from "./live-view.ts";
import styles from "./pane.module.css";
import { useRecent } from "./recent.ts";
import { contained, type Placed, pinched, readable, type Size, type Spot } from "./zoom.ts";

const MARK_MS = 2500;
const LABEL_ROOM = 100;

const MARKS: Partial<Record<Static<typeof Step>["kind"], "clicked" | "filled" | "chosen">> = {
	click: "clicked",
	fill: "filled",
	select: "chosen",
};

interface Point {
	readonly clientX: number;
	readonly clientY: number;
}

/**
 * The live picture of a window sized `size`, marking where the agent's `lastStep` was taken; `narrow` is a
 * phone's form.
 */
export function Screen({
	live,
	size,
	driving,
	narrow,
	lastStep,
	children,
}: {
	readonly live: LiveView;
	readonly size: Size;
	readonly driving: boolean;
	readonly narrow: boolean;
	readonly lastStep: Static<typeof Step> | undefined;
	readonly children: ReactNode;
}): JSX.Element {
	const { t } = useMessages(messages);
	const frame = useSyncExternalStore(live.follow, live.frame);
	const view = useRef<HTMLDivElement>(null);
	const stage = useRef<HTMLDivElement>(null);
	const keys = useRef<HTMLTextAreaElement>(null);
	const fingers = useRef<Fingers>(undefined);
	const [room, setRoom] = useState<Size>();
	const [captured, setCaptured] = useState<Size>();
	const [moved, setMoved] = useState<Placed>();
	const [pasteRefused, setPasteRefused] = useState(false);
	const page = captured ?? size;

	useEffect(() => {
		if (stage.current === null) {
			return undefined;
		}

		const observer = new ResizeObserver(([entry]) => {
			if (entry !== undefined && entry.contentRect.width > 0 && entry.contentRect.height > 0) {
				setRoom({ width: entry.contentRect.width, height: entry.contentRect.height });
			}
		});

		observer.observe(stage.current);

		return () => {
			observer.disconnect();
		};
	}, []);

	const whole = room === undefined ? undefined : contained(page, room);

	const placed =
		narrow && room !== undefined ? (moved ?? readable(page, room)) : whole && { ...whole, left: 0, top: 0 };

	const box =
		narrow || whole === undefined ? room : { width: page.width * whole.scale, height: page.height * whole.scale };

	const send = (eventType: string, at: Point, extra: object) => {
		const picture = view.current?.querySelector("img");

		if (driving && picture && picture.naturalWidth > 0) {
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

	// While driving, a finger's drag scrolls the page and its tap arrives as a click; else the drag moves the picture.
	const touch = (event: TouchEvent<HTMLDivElement>) => {
		const before = fingers.current;
		const now = fingersOf(event.touches, event.currentTarget.getBoundingClientRect());
		fingers.current = now;

		if (event.type !== "touchmove" || before === undefined || now?.count !== before.count) {
			return;
		}

		if (driving && now.count === 1) {
			send("mouseWheel", now, { deltaX: before.at.x - now.at.x, deltaY: before.at.y - now.at.y });
		} else if (narrow && placed !== undefined && room !== undefined) {
			setMoved(pinched(page, room, placed, before.at, now.at, now.apart / before.apart));
		}
	};

	const typed = (field: HTMLTextAreaElement) => {
		live.text(field.value);
		field.value = "";
	};

	const press = (name: "Tab" | "Escape" | "Enter") => () => {
		live.press(name);
	};

	const paste = async () => {
		try {
			live.text(await navigator.clipboard.readText());
			setPasteRefused(false);
		} catch {
			setPasteRefused(true);
		}
	};

	return (
		<>
			<div
				className={styles["stage"]}
				data-narrow={narrow ? "" : undefined}
				ref={stage}
				style={narrow ? undefined : { aspectRatio: `${String(page.width)} / ${String(page.height)}` }}
			>
				<div
					aria-label={t("pane")}
					className={styles["view"]}
					data-driving={driving ? "" : undefined}
					data-narrow={narrow ? "" : undefined}
					onMouseDown={(event) => {
						mouse("mousePressed", event);
					}}
					onMouseMove={(event) => {
						send(
							"mouseMoved",
							event,
							event.buttons === 0 ? { button: "none" } : { button: heldOf(event.buttons) },
						);
					}}
					onMouseUp={(event) => {
						mouse("mouseReleased", event);
					}}
					onTouchCancel={touch}
					onTouchEnd={touch}
					onTouchMove={touch}
					onTouchStart={touch}
					onWheel={(event: WheelEvent<HTMLDivElement>) => {
						send("mouseWheel", event, { deltaX: event.deltaX, deltaY: event.deltaY });
					}}
					ref={view}
					role="application"
					style={box === undefined ? undefined : { inlineSize: box.width, blockSize: box.height }}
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
						<Text className={styles["waiting"]}>{t("connecting")}</Text>
					) : (
						<div className={styles["picture"]} style={placed === undefined ? undefined : placeOf(placed, page)}>
							<img
								alt=""
								className={styles["frame"]}
								draggable={false}
								onLoad={({ currentTarget: { naturalWidth: width, naturalHeight: height } }) => {
									setCaptured((was) =>
										was?.width === width && was.height === height ? was : { width, height },
									);
								}}
								src={frame}
							/>
							{lastStep === undefined || placed === undefined ? null : (
								<Mark key={lastStep.id} scale={placed.scale} step={lastStep} />
							)}
						</div>
					)}
					{children}
				</div>
			</div>
			{narrow && driving ? (
				<>
					<span className={styles["hint"]}>{t(pasteRefused ? "cannotPaste" : "phoneHint")}</span>
					<div className={styles["keyRow"]}>
						<Button className={styles["plain"]} hierarchy="secondary" onClick={press("Tab")}>
							Tab
						</Button>
						<Button className={styles["plain"]} hierarchy="secondary" onClick={press("Escape")}>
							{t("keyEscape")}
						</Button>
						<Button className={styles["plain"]} hierarchy="secondary" onClick={press("Enter")}>
							Enter
						</Button>
						<Button
							className={styles["plain"]}
							hierarchy="secondary"
							onClick={() => {
								void paste();
							}}
						>
							{t("paste")}
						</Button>
					</div>
				</>
			) : null}
		</>
	);
}

/** Where the agent's `step` was taken, for a moment after it. */
function Mark({ step, scale }: { readonly step: Static<typeof Step>; readonly scale: number }): JSX.Element | null {
	const { t } = useMessages(messages);
	const recent = useRecent(step.at, MARK_MS);
	const text = MARKS[step.kind];

	if (!recent || step.box === undefined || text === undefined) {
		return null;
	}

	const { x, y, width, height } = step.box;

	return (
		<div
			className={styles["mark"]}
			data-browser-mark=""
			data-near-start={(x + width) * scale < LABEL_ROOM ? "" : undefined}
			style={{ left: x * scale, top: y * scale, inlineSize: width * scale, blockSize: height * scale }}
		>
			<span className={styles["markText"]}>{t(text)}</span>
		</div>
	);
}

function placeOf({ scale, left, top }: Placed, page: Size): object {
	return { left, top, inlineSize: page.width * scale, blockSize: page.height * scale };
}

/** One or more fingers on the picture: their middle in the box and on the screen, and how far apart they are. */
interface Fingers extends Point {
	readonly count: number;
	readonly at: Spot;
	readonly apart: number;
}

function fingersOf(touches: TouchList, box: DOMRect): Fingers | undefined {
	const first = touches[0];
	const second = touches[1] ?? first;

	if (first === undefined || second === undefined) {
		return undefined;
	}

	const clientX = (first.clientX + second.clientX) / 2;
	const clientY = (first.clientY + second.clientY) / 2;

	return {
		count: Math.min(2, touches.length),
		clientX,
		clientY,
		at: { x: clientX - box.left, y: clientY - box.top },
		apart: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY) || 1,
	};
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
