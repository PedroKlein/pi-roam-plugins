// A slide with what is said about it: pins on its parts, the open thread beside its part, and where the others point.
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import type { FrameHandle } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import { type Box, boxOf, Comment, Cursors, type Draft, NewComment, Pin, Ring, type Room } from "../artifacts/web.tsx";
import { SLIDE, type Slide } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./commented.module.css";
import { type HeldDeck, Paper } from "./slide-frame.tsx";

const NOTHING: readonly (Box | null)[] = [];
const ASIDE = { w: 326, gap: 16, least: 300 } as const;
/** How far beside the slide a thread may stand. */
const EDGE = 24;
const CURSOR_MS = 50;
/** How far a pin reaches over the corner it stands on, and beside it. */
const PIN = { over: 18, beside: 22 } as const;

interface Point {
	readonly x: number;
	readonly y: number;
}

export function Commented({
	room,
	held,
	slide,
	style,
	isOther,
	width,
	isCommenting,
	isBare = false,
}: {
	readonly room: Room;
	readonly held: HeldDeck;
	readonly slide: Slide;
	readonly style: Style;
	readonly isOther?: boolean;
	readonly width: number;
	readonly isCommenting: boolean;
	/** Whether it shows the slide alone, without what is said on it. */
	readonly isBare?: boolean;
}): ReactNode {
	const { t } = useMessages(messages);
	const { open, setOpen, talk, move } = room;
	const frame = useRef<FrameHandle>(null);
	const paper = useRef<HTMLDivElement>(null);
	const [found, setFound] = useState<{ readonly on: string; readonly boxes: readonly (Box | null)[] }>();
	const [hover, setHover] = useState<{ readonly on: string; readonly box: Box }>();
	const [written, setWritten] = useState<Draft>();
	const [lastOpen, setLastOpen] = useState(open);
	const canComment = isCommenting && talk.can.join !== undefined;
	const k = width / SLIDE.w;

	if (open !== lastOpen) {
		setLastOpen(open);

		if (open !== undefined) {
			setWritten(undefined);
		}
	}

	const lines = room.comments.filter(
		({ id, on, resolved }) => !isBare && on === slide.id && (!resolved || id === open?.comment),
	);

	const boxes = found?.on === slide.id ? found.boxes : NOTHING;

	const placed = lines.map((line, at) => ({
		line,
		box: boxOf(line, SLIDE, boxes[at]),
		isGone: line.part.path !== "" && boxes[at] === null,
	}));

	const shown = placed.find(({ line }) => line.id === open?.comment);
	const draft = !isBare && written?.on === slide.id ? written : undefined;
	const ringed = shown?.box ?? draft?.box;

	const at = ({ clientX, clientY }: { readonly clientX: number; readonly clientY: number }): Point => {
		const { left, top } = paper.current?.getBoundingClientRect() ?? { left: 0, top: 0 };

		return { x: (clientX - left) / k, y: (clientY - top) / k };
	};

	const write = async ({ x, y }: Point): Promise<void> => {
		const part = await frame.current?.at(x, y);
		setHover(undefined);
		setOpen(undefined);

		setWritten({
			...(part ?? { part: { name: "", path: "", text: "" }, box: { x: 0, y: 0, w: SLIDE.w, h: SLIDE.h } }),
			on: slide.id,
			size: SLIDE,
		});
	};

	const point = useThrottled(async (now: Point | undefined): Promise<void> => {
		move(now === undefined ? { kind: "away" } : { kind: "cursor", page: slide.id, ...now });
		const part = now === undefined || !canComment ? null : await frame.current?.at(now.x, now.y);
		setHover(part === null || part === undefined ? undefined : { on: slide.id, box: part.box });
	});

	return (
		<div className={styles["slide"]} data-slide={slide.id} style={{ width, "--k": 1 } as CSSProperties}>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: people comment on what they point at; the list has the rest */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: the same */}
			<div
				data-commenting={canComment || undefined}
				onClick={(event) => {
					if (canComment) {
						void write(at(event));
					}
				}}
				onPointerLeave={() => {
					point(undefined);
				}}
				onPointerMove={(event) => {
					point(at(event));
				}}
				ref={paper}
			>
				<Paper
					held={held}
					isOther={isOther ?? false}
					onBoxes={(now) => {
						setFound({ on: slide.id, boxes: now });
					}}
					parts={lines.map(({ part }) => part)}
					ref={frame}
					slide={slide}
					style={style}
					width={width}
				>
					{canComment && hover?.on === slide.id && draft === undefined ? <Ring box={hover.box} isHint /> : null}
					{ringed === undefined ? null : <Ring box={ringed} />}
					<Cursors page={slide.id} />
				</Paper>
			</div>
			{held.data.busy.some((each) => each.slide === slide.id) ? (
				<output className={styles["busy"]}>{t("changing")}</output>
			) : null}
			{placed.map(({ line, box }) => (
				<Pin box={pinned(scaled(box, k), width)} key={line.id} line={line} />
			))}
			{shown === undefined ? null : (
				<Beside box={scaled(shown.box, k)} key={shown.line.id} width={width}>
					<Comment isGone={shown.isGone} line={shown.line} />
				</Beside>
			)}
			{draft === undefined ? null : (
				<Beside box={scaled(draft.box, k)} key={`${draft.part.path} ${draft.part.name}`} width={width}>
					<NewComment
						draft={draft}
						onClose={() => {
							setWritten(undefined);
						}}
					/>
				</Beside>
			)}
		</div>
	);
}

/** A thread at its part: beside it where there is room, or else at the slide's nearer edge; below it on a small slide. */
function Beside({
	box,
	width,
	children,
}: {
	readonly box: Box;
	readonly width: number;
	readonly children: ReactNode;
}): ReactNode {
	const height = (width * SLIDE.h) / SLIDE.w;
	const w = Math.min(ASIDE.w, width);
	const isBelow = width < 2 * ASIDE.w;
	const right = Math.min(box.x + box.w + ASIDE.gap, width + EDGE - w);
	const left = Math.max(box.x - ASIDE.gap - w, -EDGE);
	const overRight = box.x + box.w - right;
	const overLeft = left + w - box.x;
	const beside = overRight <= Math.max(0, overLeft) ? right : left;
	const y = isBelow ? box.y + Math.min(box.h, height / 2) + ASIDE.gap : box.y;
	const top = isBelow ? y : Math.max(0, Math.min(y, height - ASIDE.least));

	return (
		<div
			className={styles["beside"]}
			style={{
				left: isBelow ? Math.max(0, Math.min(box.x, width - w)) : beside,
				top,
				inlineSize: w,
				maxBlockSize: Math.max(ASIDE.least, height - top),
			}}
		>
			{children}
		</div>
	);
}

function scaled({ x, y, w, h }: Box, k: number): Box {
	return { x: x * k, y: y * k, w: w * k, h: h * k };
}

/** Where a pin has room: it stands on the part's upper right corner, and the slide may be cut off at its edges. */
function pinned({ x, y, w, h }: Box, width: number): Box {
	return { x, y: Math.max(y, PIN.over), w: Math.min(w, width - x - PIN.beside), h };
}

/** Calls at most once in a while, and always with the last. */
function useThrottled(call: (at: Point | undefined) => Promise<void>): (at: Point | undefined) => void {
	const newest = useRef(call);
	const last = useRef<Point>(undefined);
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => {
		newest.current = call;
	});

	useEffect(
		() => () => {
			clearTimeout(timer.current);
		},
		[],
	);

	return useCallback((at) => {
		last.current = at;

		timer.current ??= setTimeout(() => {
			timer.current = undefined;
			void newest.current(last.current);
		}, CURSOR_MS);
	}, []);
}
