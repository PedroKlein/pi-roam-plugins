// The canvas: a page's screens in their sections, with notes, comments, picks and the others' cursors. People move over
// it freely; a screen's own content never gets the pointer, it is asked which part is under it.
import { Button } from "@earendil-works/elanor-react";
import { CheckIcon, useAction, useEvents, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type CSSProperties,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { Line } from "../artifacts/contract.ts";
import type { FrameHandle } from "../artifacts/drawing.tsx";
import type { Style } from "../artifacts/looks.ts";
import {
	type Box,
	boxOf,
	Comment,
	Cursors,
	type Draft,
	Face,
	NewComment,
	type People,
	Pin,
	Ring,
	type Room,
} from "../artifacts/web.tsx";
import type { Page, Screen } from "../contract.ts";
import { messages } from "../messages.ts";
import { BesideScreen } from "./beside-screen.tsx";
import type { Camera } from "./camera.ts";
import styles from "./canvas.module.css";
import { STAGES, type Stage, sizeOn } from "./drawn.ts";
import { layOut, type Placed, type PlacedScreen, type PlacedSection, screenAt, stack } from "./layout.ts";
import { DRAGGED, NoteText, SectionNotes } from "./notes.tsx";
import { type HeldMockup, ScreenFrame } from "./screen-frame.tsx";

/** What a press on the canvas does. */
export type Tool = "move" | "comment";

const STAGE_NAME = {
	session: "onSession",
	sessionDark: "onSessionDark",
	list: "onList",
	phone: "onPhone",
} as const satisfies Record<Stage, string>;

const CURSOR_MS = 33;
const SEES_MS = 60;
const SEES_AGAIN_MS = 1000;
const WHEEL_ZOOM = 300;
/** How small the distances get, in the window's pixels, before what stands in them no longer fits. */
const ROOM = { picks: 0.43, names: 0.33, headings: 0.24 } as const;
const ARROW = 80;
const KEY_ZOOM = 1.25;
const SMALL_MARGIN = 24;
const SMALL_COLUMN = 185;
/** Wider than a phone or a small tablet: such screens stand below each other in the tab. */
const WIDE = 700;
const NOWHERE: Box = { x: 0, y: 0, w: 0, h: 0 };
/** What shows around a comment opened from the list, and the room its thread takes beside the screen. */
const NEAR = 60;
const THREAD_ROOM = 390;

interface CanvasProps {
	readonly held: HeldMockup;
	readonly style: Style;
	readonly room: Room;
	readonly page: Page | undefined;
	readonly camera: Camera;
	readonly tool: Tool;
	/** Shows the screens as they were before this round. */
	readonly isBefore: boolean;
	/** Shows the look's other scheme: dark where it is light. */
	readonly isOther?: boolean;
	/** The side tab's way: picks below the options. */
	readonly isSmall?: boolean;
	readonly isNoting: boolean;
	readonly onNoted: () => void;
	/** Whose view this one follows. */
	readonly following?: string | undefined;
	readonly onFollowed?: (page: string) => void;
	/** The person moved the view themselves. */
	readonly onMoved?: () => void;
}

interface Hover {
	readonly screen: string;
	readonly box: Box;
}

export function Canvas(props: CanvasProps): ReactNode {
	const {
		held,
		style,
		room,
		page,
		camera,
		tool,
		isBefore,
		isOther = false,
		isSmall = false,
		isNoting,
		onNoted,
	} = props;

	const { comments, people, open, setOpen } = room;
	const { t } = useMessages(messages);
	const { screens, notes, round, busy } = held.data;
	const pageId = page?.id ?? "";
	const [stage, setStage] = useState<Stage>("session");
	const [draft, setDraft] = useState<Draft>();
	const [hover, setHover] = useState<Hover>();
	const frame = useRef<HTMLDivElement>(null);
	const frames = useRef(new Map<string, FrameHandle>());

	const columns = useColumns(frame, isSmall);

	const placed = useMemo(() => {
		const shown = screens.filter((screen) => screen.page === pageId && !(isBefore && isNew(screen, round)));
		const beside = notes.filter((note) => note.page === pageId);
		const sizeOf = (screen: Screen) => sizeOn(screen, stage);
		const isWide = shown.some((screen) => sizeOf(screen).w > WIDE);

		return isSmall ? stack(shown, beside, sizeOf, isWide ? 1 : columns) : layOut(shown, beside, sizeOf);
	}, [screens, notes, pageId, isBefore, round, stage, isSmall, columns]);

	const comment = useCallback(
		async (point: { readonly x: number; readonly y: number }): Promise<void> => {
			const on = screenAt(placed, point);
			const handle = on === undefined ? undefined : frames.current.get(on.screen.id);
			setOpen(undefined);

			if (on === undefined || handle === undefined) {
				setDraft(undefined);

				return;
			}

			const found = await handle.at(point.x - on.x, point.y - on.y);
			const whole = { part: { name: "", path: "", text: "" }, box: { x: 0, y: 0, w: on.w, h: on.h } };
			setDraft({ on: on.screen.id, size: { w: on.w, h: on.h }, ...(found ?? whole) });
		},
		[placed, setOpen],
	);

	const hint = useCallback(
		async (point: { readonly x: number; readonly y: number } | undefined): Promise<void> => {
			const on = point === undefined ? undefined : screenAt(placed, point);
			const handle = on === undefined ? undefined : frames.current.get(on.screen.id);

			if (point === undefined || on === undefined || handle === undefined) {
				setHover(undefined);

				return;
			}

			const found = await handle.at(point.x - on.x, point.y - on.y);
			setHover(found === null ? undefined : { screen: on.screen.id, box: found.box });
		},
		[placed],
	);

	const canComment = tool === "comment" && held.can.join !== undefined;
	const world = useCanvas({ ...props, frame, placed, pageId, comment, hint, canComment });

	useEffect(() => {
		camera.fit(placed, isSmall ? SMALL_MARGIN : undefined);
	}, [camera, placed, isSmall]);

	const reveal = useEffectEvent((): void => {
		const line = comments.find(({ id }) => id === open?.comment);
		const on = placed.sections.flatMap((section) => section.screens).find(({ screen }) => screen.id === line?.on);

		if (line !== undefined && on !== undefined) {
			const { x, y, w, h } = on;
			camera.reveal({ x, y: y + Math.max(0, line.spot.y * h - NEAR), w, h: 2 * NEAR }, isSmall ? 0 : THREAD_ROOM);
		}
	});

	useEffect(() => {
		if (open?.from !== undefined) {
			reveal();
		}
	}, [open]);

	const [lastOpen, setLastOpen] = useState(open);

	if (open !== lastOpen) {
		setLastOpen(open);

		if (open !== undefined) {
			setDraft(undefined);
		}
	}

	const noteSection = isNoting ? nearest(placed, camera) : undefined;

	return (
		<div
			aria-label={t("canvas")}
			className={styles["canvas"]}
			data-canvas={pageId}
			data-tool={canComment ? "comment" : "move"}
			ref={frame}
			role="application"
			// biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys move the canvas
			tabIndex={0}
		>
			<div className={styles["world"]} ref={world} style={{ "--u": placed.unit } as CSSProperties}>
				{placed.sections.map((section) => (
					<div data-section={section.title} key={section.title}>
						<div
							className={styles["heading"]}
							data-above={aboveOf(section)}
							style={{ left: section.x, top: section.y, width: section.w === 0 ? undefined : section.w }}
						>
							<h2>{section.title}</h2>
						</div>
						{section.screens.map((each) => (
							<OneScreen
								{...{ held, style, people, camera, stage, isOther, isSmall }}
								comments={comments.filter(
									({ id, on, resolved }) => on === each.screen.id && (!resolved || id === open?.comment),
								)}
								draft={draft?.on === each.screen.id ? draft : undefined}
								frames={frames}
								hover={
									canComment && draft === undefined && hover?.screen === each.screen.id ? hover.box : undefined
								}
								isBefore={isBefore}
								isBusy={busy.some(({ screen }) => screen === each.screen.id)}
								isNamed={section.isNamed}
								key={each.screen.id}
								onDraft={setDraft}
								open={open?.comment}
								placed={each}
								round={round}
							/>
						))}
						<SectionNotes {...{ held, people, camera, section }} unit={placed.unit}>
							{noteSection?.title === section.title && held.can.join !== undefined ? (
								<NewNote held={held} onDone={onNoted} page={pageId} section={section.title} />
							) : null}
						</SectionNotes>
					</div>
				))}
				{isSmall ? null : <Cursors page={pageId} />}
			</div>
			{!isSmall && placed.sections.some(({ screens: row }) => row.some(({ screen }) => screen.look === "roam")) ? (
				<Stages onStage={setStage} stage={stage} />
			) : null}
			{placed.sections.length === 0 ? (
				<div className={styles["empty"]}>
					<strong>{t("nothingYet")}</strong>
					{t("nothingYetAbout")}
				</div>
			) : null}
		</div>
	);
}

/** What stands between a section's heading and its screens. */
function aboveOf({ isNamed, screens }: PlacedSection): "picks" | "names" | undefined {
	if (!isNamed) {
		return undefined;
	}

	return screens.some(({ screen }) => screen.option !== undefined) ? "picks" : "names";
}

/** Which of Pi Roam's pages the plugin's parts are shown on. */
function Stages({ stage, onStage }: { readonly stage: Stage; readonly onStage: (stage: Stage) => void }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<fieldset
			className={styles["stages"]}
			onPointerDown={(event) => {
				event.stopPropagation();
			}}
		>
			<legend>{t("showItOn")}</legend>
			{STAGES.map((each) => (
				<button
					aria-pressed={each === stage}
					key={each}
					onClick={() => {
						onStage(each);
					}}
					type="button"
				>
					{t(STAGE_NAME[each])}
				</button>
			))}
		</fieldset>
	);
}

function OneScreen({
	placed,
	held,
	people,
	camera,
	stage,
	round,
	comments,
	draft,
	open,
	hover,
	frames,
	style,
	isBefore,
	isOther,
	isBusy,
	isNamed,
	isSmall,
	onDraft,
}: {
	readonly placed: PlacedScreen;
	readonly held: HeldMockup;
	readonly style: Style;
	readonly people: People;
	readonly camera: Camera;
	readonly stage: Stage;
	readonly round: number;
	readonly comments: readonly Line[];
	readonly draft: Draft | undefined;
	readonly open: string | undefined;
	readonly hover: Box | undefined;
	readonly frames: RefObject<Map<string, FrameHandle>>;
	readonly isBefore: boolean;
	readonly isOther: boolean;
	readonly isBusy: boolean;
	readonly isNamed: boolean;
	readonly isSmall: boolean;
	readonly onDraft: (draft: Draft | undefined) => void;
}): ReactNode {
	const { screen, x, y, w, h } = placed;
	const [boxes, setBoxes] = useState<readonly (Box | null)[]>([]);
	const version = isBefore && screen.round === round ? (screen.earlier ?? screen.version) : screen.version;
	const shown = comments.find(({ id }) => id === open);
	const found = shown === undefined ? undefined : boxes[comments.indexOf(shown)];
	const shownBox = shown === undefined ? NOWHERE : boxOf(shown, placed, found);
	const isPicked = held.data.picks.some(({ by, ...pick }) => by.key === people.me && pick.screen === screen.id);
	const name = screen.option === undefined ? screen.title : `${screen.option} ${screen.title}`;

	const hold = useCallback(
		(handle: FrameHandle | null) => {
			if (handle !== null) {
				frames.current.set(screen.id, handle);
			}
		},
		[frames, screen.id],
	);

	return (
		<section
			aria-label={name}
			className={styles["screen"]}
			data-screen={screen.id}
			style={{ left: x, top: y, width: w, height: h }}
		>
			{isNamed ? (
				<header className={styles["label"]} data-option={screen.option === undefined ? undefined : ""}>
					<span className={styles["name"]}>
						{screen.option === undefined ? null : <strong>{screen.option}</strong>} {screen.title}
					</span>
					<Badge isBefore={isBefore} round={round} screen={screen} />
					{screen.option === undefined || isSmall ? null : (
						<PickPill held={held} people={people} screen={screen} />
					)}
				</header>
			) : null}
			<div
				className={styles["paper"]}
				data-chosen={shown !== undefined || draft !== undefined || (isSmall && isPicked) || undefined}
			>
				<ScreenFrame
					held={held}
					style={style}
					isOther={isOther}
					onBoxes={setBoxes}
					parts={comments.map(({ part }) => part)}
					ref={hold}
					screen={screen}
					stage={stage}
					title={name}
					version={version}
				/>
				{isBusy ? <Changing comments={comments} people={people} /> : null}
			</div>
			{hover === undefined ? null : <Ring box={hover} isHint />}
			{comments.map((comment, at) => (
				<Pin box={boxOf(comment, placed, boxes[at])} key={comment.id} line={comment} />
			))}
			{shown === undefined ? null : (
				<>
					<Ring box={shownBox} />
					<BesideScreen {...{ camera, isSmall, placed }} box={shownBox} key={shown.id}>
						<Comment isGone={shown.part.path !== "" && found === null} line={shown} />
					</BesideScreen>
				</>
			)}
			{draft === undefined ? null : (
				<>
					<Ring box={draft.box} />
					<BesideScreen {...{ camera, isSmall, placed }} box={draft.box} key={draft.part.path}>
						<NewComment
							draft={draft}
							onClose={() => {
								onDraft(undefined);
							}}
						/>
					</BesideScreen>
				</>
			)}
			{isSmall && screen.option !== undefined ? <PickButton held={held} people={people} screen={screen} /> : null}
		</section>
	);
}

function Badge({
	screen,
	round,
	isBefore,
}: {
	readonly screen: Screen;
	readonly round: number;
	readonly isBefore: boolean;
}): ReactNode {
	const { t } = useMessages(messages);

	if (round === 1 || isBefore || screen.round !== round) {
		return null;
	}

	return <span className={styles["badge"]}>{t(isNew(screen, round) ? "isNew" : "changed")}</span>;
}

function isNew({ madeRound }: Screen, round: number): boolean {
	return round > 1 && madeRound === round;
}

function Changing({ comments, people }: { readonly comments: readonly Line[]; readonly people: People }): ReactNode {
	const { t } = useMessages(messages);

	const names = [
		...new Set(
			comments
				.flatMap(({ wrote }) => wrote)
				.filter(({ by }) => !by.agent)
				.toSorted((a, b) => Number(b.by.key === people.me) - Number(a.by.key === people.me))
				.map(({ by }) => (by.key === people.me ? t("you").toLowerCase() : by.name)),
		),
	];

	const last = names.at(-1);
	const all = last === undefined || names.length === 1 ? last : t("listed", names.slice(0, -1), last);

	return (
		<output className={styles["changing"]}>
			<strong>{t("changing")}</strong>
			{people.isShared && all !== undefined ? t("changingFor", all) : null}
		</output>
	);
}

function usePick(held: HeldMockup, screen: Screen, people: People) {
	const action = useAction(held);
	const on = held.data.picks.filter((pick) => pick.screen === screen.id).map(({ by }) => by);
	const isMine = on.some(({ key }) => key === people.me);
	const join = held.can.join;

	return {
		on,
		isMine,
		pick:
			join === undefined
				? undefined
				: () =>
						void action.overlap(async (context) =>
							join.pick(
								{ page: screen.page, section: screen.section, screen: isMine ? null : screen.id },
								context,
							),
						),
	};
}

function PickPill({
	held,
	screen,
	people,
}: {
	readonly held: HeldMockup;
	readonly screen: Screen;
	readonly people: People;
}): ReactNode {
	const { t } = useMessages(messages);
	const { on, isMine, pick } = usePick(held, screen, people);

	if (pick === undefined && on.length === 0) {
		return null;
	}

	return (
		<button
			aria-label={t("pickOption", screen.option ?? "")}
			aria-pressed={isMine}
			className={styles["pill"]}
			data-mockup-pick={screen.id}
			disabled={pick === undefined}
			onClick={pick}
			type="button"
		>
			{pick === undefined ? null : t("pick")}
			{on.length === 0 ? null : (
				<span className={styles["faces"]}>
					{on.map((who) => (
						<Face key={who.key} people={people} who={who} />
					))}
				</span>
			)}
		</button>
	);
}

function PickButton({
	held,
	screen,
	people,
}: {
	readonly held: HeldMockup;
	readonly screen: Screen;
	readonly people: People;
}): ReactNode {
	const { t } = useMessages(messages);
	const { isMine, pick } = usePick(held, screen, people);

	return pick === undefined ? null : (
		<div className={styles["pickBelow"]}>
			<Button
				aria-pressed={isMine}
				data-mockup-pick={screen.id}
				hierarchy={isMine ? "primary" : "secondary"}
				iconStart={isMine ? <CheckIcon /> : undefined}
				onClick={pick}
			>
				{isMine ? t("picked") : t("pickOption", screen.option ?? "")}
			</Button>
		</div>
	);
}

function NewNote({
	held,
	page,
	section,
	onDone,
}: {
	readonly held: HeldMockup;
	readonly page: string;
	readonly section: string;
	readonly onDone: () => void;
}): ReactNode {
	const action = useAction(held);

	return (
		<NoteText
			onDone={(text) => {
				const join = held.can.join;
				onDone();

				if (text !== "" && join !== undefined) {
					void action.overlap(async (context) =>
						join.note({ id: crypto.randomUUID(), page, section, text }, context),
					);
				}
			}}
		/>
	);
}

/** The section nearest to the middle of what the person sees. */
function nearest({ sections }: Placed, camera: Camera): PlacedSection | undefined {
	const { y, h } = camera.area();
	const middle = y + h / 2;

	const far = (section: PlacedSection): number => {
		const under = section.column.y + Math.max(section.column.h, ...section.screens.map((each) => each.h));

		return middle < section.y ? section.y - middle : Math.max(0, middle - under);
	};

	return sections.toSorted((a, b) => far(a) - far(b))[0];
}

/** How many screens stand side by side in the tab. */
function useColumns(frame: RefObject<HTMLElement | null>, isSmall: boolean): number {
	const [columns, setColumns] = useState(2);

	useEffect(() => {
		const element = frame.current;

		if (element === null || !isSmall) {
			return undefined;
		}

		const watch = new ResizeObserver(() => {
			setColumns(Math.max(1, Math.floor((element.clientWidth - 2 * SMALL_MARGIN) / SMALL_COLUMN)));
		});

		watch.observe(element);

		return () => {
			watch.disconnect();
		};
	}, [frame, isSmall]);

	return columns;
}

interface Point {
	readonly x: number;
	readonly y: number;
}

/** Moves the canvas by pointer, wheel, touch and keys, and tells the others what this person does on it. */
function useCanvas({
	room: { people, talk, move },
	camera,
	frame,
	placed,
	pageId,
	canComment,
	following,
	comment,
	hint,
	onMoved,
	onFollowed,
	isSmall = false,
}: CanvasProps & {
	readonly frame: RefObject<HTMLDivElement | null>;
	readonly placed: Placed;
	readonly pageId: string;
	readonly canComment: boolean;
	readonly comment: (point: Point) => Promise<void>;
	readonly hint: (point: Point | undefined) => Promise<void>;
}): RefObject<HTMLDivElement | null> {
	const world = useRef<HTMLDivElement>(null);

	const tell = useEffectEvent<Room["move"]>((moving) => {
		if (!isSmall) {
			move(moving);
		}
	});

	const press = useEffectEvent((point: Point) => {
		if (canComment) {
			void hint(undefined);
			void comment(camera.toWorld(point));
		}
	});

	const point = useEffectEvent((at: Point | undefined) => {
		if (canComment) {
			void hint(at === undefined ? undefined : camera.toWorld(at));
		}
	});

	const moved = useEffectEvent(() => {
		onMoved?.();
	});

	const showAll = useEffectEvent(() => {
		camera.fit(placed, isSmall ? SMALL_MARGIN : undefined);
	});

	useEffect(() => {
		const element = frame.current;
		const inner = world.current;

		if (element === null || inner === null) {
			return undefined;
		}

		const detach = camera.attach(element, inner);
		const resized = new ResizeObserver(showAll);
		resized.observe(element);

		const undo = listenOn(element, camera, {
			press,
			moved,
			point: throttled(CURSOR_MS, (at) => {
				point(at);
				tell(at === undefined ? { kind: "away" } : { kind: "cursor", page: pageId, ...camera.toWorld(at) });
			}),
		});

		return () => {
			undo();
			resized.disconnect();
			detach();
			tell({ kind: "away" });
		};
	}, [camera, frame, pageId]);

	const { unit } = placed;

	useLayoutEffect(() => {
		const element = world.current;

		const drop = (): void => {
			const space = camera.now().k * unit;

			for (const [what, least] of Object.entries(ROOM)) {
				element?.toggleAttribute(`data-no-${what}`, space < least);
			}
		};

		drop();

		return camera.listen(drop);
	}, [camera, unit]);

	useEffect(() => {
		if (!people.isShared) {
			return undefined;
		}

		const sees = (): void => {
			tell({ kind: "sees", page: pageId, area: camera.area() });
		};

		sees();
		const again = setInterval(sees, SEES_AGAIN_MS);
		const unlisten = camera.listen(throttled(SEES_MS, sees));

		return () => {
			clearInterval(again);
			unlisten();
		};
	}, [camera, pageId, people.isShared]);

	useEvents(talk.can.read?.motion, ({ value: { key, moving } }) => {
		if (key === following && moving.kind === "sees") {
			if (moving.page === pageId) {
				camera.show(moving.area);
			} else {
				onFollowed?.(moving.page);
			}
		}
	});

	return world;
}

function listenOn(
	element: HTMLElement,
	camera: Camera,
	on: {
		readonly press: (point: Point) => void;
		readonly point: (point: Point | undefined) => void;
		readonly moved: () => void;
	},
): () => void {
	const pointers = new Map<number, Point>();
	let started: Point | undefined;
	let isDragging = false;
	let pinched = 1;

	const at = (event: { readonly clientX: number; readonly clientY: number }): Point => {
		const { left, top } = element.getBoundingClientRect();

		return { x: event.clientX - left, y: event.clientY - top };
	};

	const isOwn = (target: EventTarget | null): boolean =>
		target instanceof Element && target.closest("button, fieldset, textarea, input, [role=note]") !== null;

	const isTyping = (target: EventTarget | null): boolean =>
		target instanceof Element &&
		target.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])") !== null;

	// Zoom mode, while ⌘/Ctrl is held or after a tap of it alone, until Esc or another tap:
	// drag a box to zoom onto it, click to zoom in (Alt: out); the wheel zooms with ⌘/Ctrl as always.
	let isHeld = false;
	let isSticky = false;
	let isTap = false;
	let box: { readonly from: Point; readonly id: number; readonly drawn: HTMLDivElement } | undefined;

	const shown = (): void => {
		if (isHeld || isSticky) {
			element.dataset["zooming"] = "";
		} else {
			delete element.dataset["zooming"];
		}
	};

	const drawBox = (from: Point, to: Point, drawn: HTMLDivElement): void => {
		drawn.style.left = `${String(Math.min(from.x, to.x))}px`;
		drawn.style.top = `${String(Math.min(from.y, to.y))}px`;
		drawn.style.width = `${String(Math.abs(to.x - from.x))}px`;
		drawn.style.height = `${String(Math.abs(to.y - from.y))}px`;
	};

	const dropBox = (): void => {
		box?.drawn.remove();
		box = undefined;
	};

	const isHere = (): boolean => element.matches(":hover") || element.contains(document.activeElement);
	const isModifier = (event: KeyboardEvent): boolean => event.key === "Meta" || event.key === "Control";

	const zoomKey = (event: KeyboardEvent): void => {
		if (event.type === "keyup") {
			if (isModifier(event)) {
				if (isTap && isHere()) {
					isSticky = !isSticky;
				}

				isHeld = false;
				isTap = false;
				shown();
			}

			return;
		}

		if (isModifier(event)) {
			if (!event.repeat && !isTyping(event.target) && isHere()) {
				isHeld = true;
				isTap = !event.shiftKey && !event.altKey;
				shown();
			}

			return;
		}

		isTap = false;

		if (event.key === "Escape" && (isSticky || box !== undefined)) {
			event.preventDefault();
			isSticky = false;
			dropBox();
			shown();
		}
	};

	const stopZooming = (): void => {
		isHeld = false;
		isTap = false;
		shown();
	};

	const menu = (event: MouseEvent): void => {
		if (event.ctrlKey || isSticky) {
			event.preventDefault();
		}
	};

	const down = (event: globalThis.PointerEvent): void => {
		if ((event.metaKey || event.ctrlKey || isSticky) && event.button === 0 && !isOwn(event.target)) {
			isTap = false;
			event.preventDefault();
			element.setPointerCapture(event.pointerId);
			const drawn = document.createElement("div");
			drawn.className = styles["zoomBox"] ?? "";
			element.append(drawn);
			box = { from: at(event), id: event.pointerId, drawn };
			drawBox(box.from, box.from, drawn);

			return;
		}

		if (isOwn(event.target) || event.button > 1) {
			return;
		}

		element.setPointerCapture(event.pointerId);
		pointers.set(event.pointerId, at(event));
		started = pointers.size === 1 ? at(event) : undefined;
	};

	const move = (event: globalThis.PointerEvent): void => {
		const now = at(event);

		if (box?.id === event.pointerId) {
			drawBox(box.from, now, box.drawn);

			return;
		}

		const before = pointers.get(event.pointerId);

		if (before === undefined) {
			on.point(isOwn(event.target) ? undefined : now);

			return;
		}

		const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];

		if (other !== undefined) {
			const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 };
			camera.pan((now.x - before.x) / 2, (now.y - before.y) / 2);
			camera.zoom(distance(now, other) / Math.max(1, distance(before, other)), middle);
			isDragging = true;
			on.moved();
		} else if (isDragging || (started !== undefined && distance(started, now) > DRAGGED)) {
			const from = isDragging ? before : (started ?? before);
			camera.pan(now.x - from.x, now.y - from.y);
			isDragging = true;
			element.dataset["dragging"] = "";
			on.moved();
		}

		if (isDragging || started === undefined) {
			pointers.set(event.pointerId, now);
		}
	};

	const up = (event: globalThis.PointerEvent): void => {
		if (box?.id === event.pointerId) {
			const { from, drawn } = box;
			const to = at(event);
			box = undefined;
			drawn.remove();

			if (event.type === "pointerup") {
				if (distance(from, to) > DRAGGED) {
					const a = camera.toWorld({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) });
					const b = camera.toWorld({ x: Math.max(from.x, to.x), y: Math.max(from.y, to.y) });
					camera.show({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
				} else {
					camera.zoom(event.altKey ? 1 / KEY_ZOOM : KEY_ZOOM, to);
				}

				on.moved();
			}

			return;
		}

		if (!pointers.delete(event.pointerId) || pointers.size > 0) {
			return;
		}

		if (!isDragging && event.type === "pointerup" && event.button === 0) {
			on.press(at(event));
		}

		isDragging = false;
		delete element.dataset["dragging"];
	};

	const wheel = (event: WheelEvent): void => {
		if (!event.ctrlKey && !event.metaKey && isScrolled(event.target)) {
			return;
		}

		event.preventDefault();
		const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;

		if (event.ctrlKey || event.metaKey) {
			isTap = false;
			camera.zoom(Math.exp((-event.deltaY * lines) / WHEEL_ZOOM), at(event));
		} else {
			const isSideways = event.shiftKey && event.deltaX === 0;
			camera.pan(-(isSideways ? event.deltaY : event.deltaX) * lines, isSideways ? 0 : -event.deltaY * lines);
		}

		on.moved();
	};

	// WebKit's pinch. Left alone it also comes as a wheel with Ctrl, which zooms a third as far as the fingers move.
	const pinch = (event: Event): void => {
		event.preventDefault();
		const { scale, clientX, clientY } = event as Pinch;

		// A touch screen's fingers are pointers too.
		if (event.type === "gesturechange" && pointers.size === 0) {
			camera.zoom(scale / pinched, at({ clientX, clientY }));
			on.moved();
		}

		pinched = scale;
	};

	const key = (event: KeyboardEvent): void => {
		if (!isTyping(event.target) && !event.altKey) {
			// + / = zooms in, - zooms out, 0 shows everything; with or without ⌘/Ctrl, like design tools.
			const zoom = { "+": KEY_ZOOM, "=": KEY_ZOOM, "-": 1 / KEY_ZOOM, _: 1 / KEY_ZOOM }[event.key];

			if (zoom !== undefined) {
				event.preventDefault();
				camera.zoom(zoom);
				on.moved();

				return;
			}

			if (event.key === "0" && !event.shiftKey) {
				event.preventDefault();
				camera.showAll();

				return;
			}
		}

		const by = { ArrowLeft: [ARROW, 0], ArrowRight: [-ARROW, 0], ArrowUp: [0, ARROW], ArrowDown: [0, -ARROW] }[
			event.key
		];

		if (event.target === element && by !== undefined) {
			event.preventDefault();
			camera.pan(by[0] ?? 0, by[1] ?? 0);
			on.moved();
		}
	};

	const leave = (): void => {
		on.point(undefined);
	};

	const undo = new AbortController();
	const { signal } = undo;
	element.addEventListener("pointerdown", down, { signal });
	element.addEventListener("pointermove", move, { signal });
	element.addEventListener("pointerup", up, { signal });
	element.addEventListener("pointercancel", up, { signal });
	element.addEventListener("pointerleave", leave, { signal });
	element.addEventListener("wheel", wheel, { signal, passive: false });
	element.addEventListener("gesturestart", pinch, { signal });
	element.addEventListener("gesturechange", pinch, { signal });
	element.addEventListener("keydown", key, { signal });
	window.addEventListener("keydown", zoomKey, { signal });
	window.addEventListener("keyup", zoomKey, { signal });
	window.addEventListener("blur", stopZooming, { signal });
	element.addEventListener("contextmenu", menu, { signal });

	return () => {
		undo.abort();
		dropBox();
		delete element.dataset["zooming"];
	};
}

/** WebKit's own event: how large the fingers' distance is, next to where they began. */
interface Pinch extends Event {
	readonly scale: number;
	readonly clientX: number;
	readonly clientY: number;
}

/** Whether it is in a list or a thread that scrolls by itself. */
function isScrolled(target: EventTarget | null): boolean {
	const box = target instanceof Element ? target.closest("[data-scrolls]") : null;

	return box !== null && box.scrollHeight > box.clientHeight;
}

function distance(a: Point, b: Point): number {
	return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Calls at most once in `ms`, and always with the last. */
function throttled<A extends readonly unknown[]>(ms: number, call: (...args: A) => void): (...args: A) => void {
	let isDue = false;
	let last: A;

	return (...args) => {
		last = args;

		if (!isDue) {
			isDue = true;

			setTimeout(() => {
				isDue = false;
				call(...last);
			}, ms);
		}
	};
}
