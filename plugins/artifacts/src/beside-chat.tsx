// The chat's place beside an artifact, as wide as the person drags the line between them.
import { nullable, num } from "@earendil-works/pi-roam/v1";
import { plugin, useMessages, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import {
	type CSSProperties,
	type KeyboardEvent,
	type PointerEvent,
	type ReactNode,
	useEffect,
	useRef,
	useState,
} from "react";
import { messages } from "../messages.ts";
import { artifactsPlugin } from "../share/plugin.ts";
import styles from "./large.module.css";

/** The width the person chose, for every artifact; `null` is the stylesheet's. */
const Width = plugin(artifactsPlugin.name).pageSlot<number | null>("chat-width", {
	initial: null,
	stored: { version: 1, schema: nullable(num()) },
});

const NARROWEST = 300;
const MAIN_NARROWEST = 400;
const KEY_STEP = 16;

const LIMITS = { "--narrowest": `${String(NARROWEST)}px`, "--main": `${String(MAIN_NARROWEST)}px` };

/** What the chat measures, and the most it may: the window can leave it less than the person chose. */
interface Room {
	readonly width: number;
	readonly widest: number;
}

export function BesideChat({
	onResize,
	children,
}: {
	readonly onResize: (() => () => void) | undefined;
	readonly children: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const side = useRef<HTMLDivElement>(null);
	const [kept, keep] = usePageSlot(Width);
	const [dragged, setDragged] = useState<number>();
	const [room, setRoom] = useState<Room>({ width: NARROWEST, widest: NARROWEST });
	const width = dragged ?? kept;

	useEffect(() => {
		const element = side.current;
		const whole = element?.parentElement;

		if (!element || !whole) {
			return undefined;
		}

		const watch = new ResizeObserver(() => {
			setRoom(roomOf(element, whole));
		});

		watch.observe(element);
		watch.observe(whole);

		return () => {
			watch.disconnect();
		};
	}, []);

	const drag = (event: PointerEvent<HTMLDivElement>): void => {
		if (event.button !== 0 || !event.isPrimary) {
			return;
		}

		event.preventDefault();
		const line = event.currentTarget;
		const from = event.clientX;
		const release = onResize?.();
		const ended = new AbortController();
		const { signal } = ended;
		let last: number | undefined;
		// An artifact is drawn in frames of their own, which would take the pointer.
		line.setPointerCapture(event.pointerId);

		const move = ({ clientX }: globalThis.PointerEvent): void => {
			if (last !== undefined || clientX !== from) {
				last = within(room.width + from - clientX, room);
				setDragged(last);
			}
		};

		line.addEventListener("pointermove", move, { signal });

		// Comes after a release, a cancelled touch and a lost window alike.
		line.addEventListener(
			"lostpointercapture",
			() => {
				ended.abort();

				if (last !== undefined) {
					keep(last);
				}

				setDragged(undefined);
				release?.();
			},
			{ signal },
		);
	};

	const step = (event: KeyboardEvent): void => {
		const by = { ArrowLeft: KEY_STEP, ArrowRight: -KEY_STEP }[event.key];

		if (by !== undefined) {
			event.preventDefault();
			keep(within(room.width + by, room));
		}
	};

	return (
		<div
			className={styles["side"]}
			ref={side}
			style={{ ...LIMITS, ...(width === null ? {} : { "--chat-width": `${String(width)}px` }) } as CSSProperties}
		>
			{/* biome-ignore lint/a11y/useSemanticElements: a separator that takes the focus is ARIA's splitter; <hr> takes none. */}
			<div
				aria-label={t("resizeChat")}
				aria-orientation="vertical"
				aria-valuemax={room.widest}
				aria-valuemin={NARROWEST}
				aria-valuenow={room.width}
				className={styles["splitter"]}
				onDoubleClick={() => {
					keep(null);
				}}
				onKeyDown={step}
				onPointerDown={drag}
				role="separator"
				tabIndex={0}
			/>
			{children}
		</div>
	);
}

function roomOf(side: HTMLElement, whole: HTMLElement): Room {
	return {
		// Not its box on the screen, which is smaller while the window opens.
		width: side.offsetWidth,
		widest: Math.max(NARROWEST, whole.clientWidth - MAIN_NARROWEST),
	};
}

function within(width: number, { widest }: Room): number {
	return Math.min(widest, Math.max(NARROWEST, Math.round(width)));
}
