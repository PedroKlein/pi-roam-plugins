// What people and Pi say about the parts of a screen: a pin on the part, and its thread beside the screen.
import { CheckIcon, CloseIcon, ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Line } from "../contract.ts";
import { messages } from "../messages.ts";
import { type Camera, useZoom } from "./camera.ts";
import styles from "./comments.module.css";
import { useEscape } from "./escape.ts";
import type { Box, FoundPart } from "./frame-talk.ts";
import type { PlacedScreen } from "./layout.ts";
import type { People } from "./people.tsx";
import type { HeldMockup } from "./screen-frame.tsx";
import type { Send } from "./sending.tsx";
import { standingOf } from "./talk.tsx";
import { Thread } from "./thread.tsx";
import { Write, type Written } from "./write.tsx";

/** From the screen's edge to its popover, and from the pin up to its top, in the window's own pixels. */
const ASIDE = 42;
const ABOVE = 70;
const EDGE = 12;
const WIDTH = 336;
const HIGHEST = 520;
/** Over the tools at the canvas's foot. */
const TOOLBAR = 84;

/** A comment being written: only its writer sees it. */
export interface Draft extends FoundPart {
	readonly screen: string;
}

/** Where a comment's part is now; none once it is gone. */
export function boxOf(
	{ part, spot }: Pick<Line, "part" | "spot">,
	{ w, h }: Pick<PlacedScreen, "w" | "h">,
	found: Box | null | undefined,
): Box {
	return part.path === "" ? { x: 0, y: 0, w, h } : (found ?? { x: spot.x * w, y: spot.y * h, w: 0, h: 0 });
}

function boxStyle({ x, y, w, h }: Box): CSSProperties {
	return { left: x, top: y, width: w, height: h };
}

export function Ring({ box, isHint = false }: { readonly box: Box; readonly isHint?: boolean }): ReactNode {
	return <div aria-hidden="true" className={styles["ring"]} data-hint={isHint || undefined} style={boxStyle(box)} />;
}

export function Pin({
	line,
	box,
	number,
	people,
	isOpen,
	onPress,
}: {
	readonly line: Line;
	readonly box: Box;
	/** Which of one's own comments it is. */
	readonly number: number;
	readonly people: People;
	readonly isOpen: boolean;
	readonly onPress: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const { id, part, first } = line;
	const standing = standingOf(line);
	const mark = first.by.key === people.me ? String(number) : first.by.name.charAt(0).toUpperCase();
	const sign = first.by.agent ? t("pi") : mark;

	return (
		<button
			aria-expanded={isOpen}
			aria-label={t("commentOn", part.name || t("wholeScreen"), people.nameOf(first.by))}
			className={styles["pin"]}
			data-comment={id}
			onClick={onPress}
			style={{ left: box.x + box.w, top: box.y, background: people.colorOf(first.by) }}
			type="button"
		>
			{standing === "answered" || standing === "resolved" ? <CheckIcon /> : sign}
		</button>
	);
}

/** The words on a part, beside its screen. */
export function OpenThread({
	line,
	held,
	pi,
	placed,
	camera,
	box,
	isGone,
	isSmall,
	people,
	onClose,
}: {
	readonly line: Line;
	readonly held: HeldMockup;
	readonly pi: Send | undefined;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
	readonly box: Box;
	readonly isGone: boolean;
	readonly isSmall: boolean;
	readonly people: People;
	readonly onClose: () => void;
}): ReactNode {
	return (
		<Aside box={box} camera={camera} isSmall={isSmall} onClose={onClose} part={line.part.name} placed={placed}>
			<Thread held={held} isGone={isGone} line={line} onClose={onClose} people={people} pi={pi} />
		</Aside>
	);
}

/** A new comment, before it is added. */
export function NewComment({
	draft,
	held,
	pi,
	placed,
	camera,
	isSmall,
	people,
	onAdded,
	onClose,
}: {
	readonly draft: Draft;
	readonly held: HeldMockup;
	readonly pi: Send | undefined;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
	readonly isSmall: boolean;
	readonly people: People;
	readonly onAdded: (comment: string) => void;
	readonly onClose: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { part, box, screen } = draft;
	const isHere = useRef(false);

	useEffect(() => {
		isHere.current = true;

		return () => {
			isHere.current = false;
		};
	}, []);

	const add = async ({ text, asks, toPi }: Written): Promise<boolean> => {
		const join = held.can.join;
		const id = crypto.randomUUID();
		const spot = { x: share(box.x + box.w, placed.w), y: share(box.y, placed.h) };

		if (join === undefined) {
			return false;
		}

		const { kind } = await action.run(async (context) =>
			join.comment({ id, screen, part, spot, text, asks: [...asks] }, context),
		);

		if (kind !== "done") {
			return false;
		}

		// Who closed it meanwhile, or began another comment, is not brought back to this one.
		if (isHere.current) {
			onAdded(id);
		}

		if (toPi) {
			await pi?.send([id]);
		}

		return true;
	};

	return (
		<Aside box={box} camera={camera} isSmall={isSmall} onClose={onClose} part={part.name} placed={placed}>
			<ErrorLine text={action.error} />
			<Write
				action={t("add")}
				hint={people.isShared ? t("onlyYou") : undefined}
				isPending={action.pending}
				isPiHere={pi !== undefined}
				label={t("yourComment")}
				onCancel={onClose}
				onWritten={add}
				people={people}
				placeholder={t("commentHint")}
			/>
		</Aside>
	);
}

/** Stands beside the screen, wherever there is room for it, at its own size however far the canvas is. */
function Aside({
	part,
	box,
	placed,
	camera,
	isSmall,
	onClose,
	children,
}: {
	readonly part: string;
	readonly box: Box;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
	readonly isSmall: boolean;
	readonly onClose: () => void;
	readonly children: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const aside = useRef<HTMLFieldSetElement>(null);
	useEscape(onClose);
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
		<fieldset
			className={styles["aside"]}
			data-aside=""
			ref={aside}
			style={{
				left: (at.x - x) / zoom - placed.x,
				top: (at.y - y) / zoom - placed.y,
				inlineSize: Math.min(WIDTH, window.w - 2 * EDGE),
				maxBlockSize: Math.min(HIGHEST, window.h - EDGE - foot),
			}}
		>
			<header className={styles["head"]}>
				<small>{t("partOn", part || t("wholeScreen"), placed.screen.option ?? placed.screen.title)}</small>
				<button aria-label={t("close")} onClick={onClose} type="button">
					<CloseIcon />
				</button>
			</header>
			{children}
		</fieldset>
	);
}

function share(part: number, whole: number): number {
	return Math.min(1, Math.max(0, part / whole));
}
