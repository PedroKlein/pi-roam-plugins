// What people and Pi say about the parts of a screen: a pin on the part, and its thread beside the screen.
import { Button, TextArea } from "@earendil-works/elanor-react";
import { CheckIcon, ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	type CSSProperties,
	type KeyboardEvent,
	type ReactNode,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import type { Comment, Screen } from "../contract.ts";
import { messages } from "../messages.ts";
import { type Camera, useZoom } from "./camera.ts";
import styles from "./comments.module.css";
import { useEscape } from "./escape.ts";
import type { Box, FoundPart } from "./frame-talk.ts";
import type { PlacedScreen } from "./layout.ts";
import { Face, type People } from "./people.tsx";
import type { HeldMockup } from "./screen-frame.tsx";

/** From the screen's edge to its popover, and from the pin up to its top, in the window's own pixels. */
const ASIDE = 42;
const ABOVE = 70;
const EDGE = 12;

/** A comment being written: only its writer sees it. */
export interface Draft extends FoundPart {
	readonly screen: string;
}

/** Where a comment's part is now; none once it is gone. */
export function boxOf({ part, spot }: Comment, { w, h }: PlacedScreen, found: Box | null | undefined): Box {
	return part.path === "" ? { x: 0, y: 0, w, h } : (found ?? { x: spot.x * w, y: spot.y * h, w: 0, h: 0 });
}

function boxStyle({ x, y, w, h }: Box): CSSProperties {
	return { left: x, top: y, width: w, height: h };
}

export function Ring({ box, isHint = false }: { readonly box: Box; readonly isHint?: boolean }): ReactNode {
	return <div aria-hidden="true" className={styles["ring"]} data-hint={isHint || undefined} style={boxStyle(box)} />;
}

export function Pin({
	comment,
	box,
	number,
	people,
	isOpen,
	onPress,
}: {
	readonly comment: Comment;
	readonly box: Box;
	/** Which of one's own comments it is. */
	readonly number: number;
	readonly people: People;
	readonly isOpen: boolean;
	readonly onPress: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const [first] = comment.said;

	if (first === undefined) {
		return null;
	}

	const isAnswered = !first.by.agent && comment.said.at(-1)?.by.agent === true;
	const mark = first.by.key === people.me ? String(number) : first.by.name.charAt(0).toUpperCase();
	const sign = first.by.agent ? t("pi") : mark;

	return (
		<button
			aria-expanded={isOpen}
			aria-label={t("commentOn", comment.part.name || t("wholeScreen"), people.nameOf(first.by))}
			className={styles["pin"]}
			data-comment={comment.id}
			onClick={onPress}
			style={{ left: box.x + box.w, top: box.y, background: people.colorOf(first.by) }}
			type="button"
		>
			{isAnswered ? <CheckIcon /> : sign}
		</button>
	);
}

/** The words on a part, beside its screen. */
export function Thread({
	comment,
	held,
	placed,
	camera,
	box,
	isGone,
	people,
	onClose,
}: {
	readonly comment: Comment;
	readonly held: HeldMockup;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
	readonly box: Box;
	readonly isGone: boolean;
	readonly people: People;
	readonly onClose: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const isQuestion = comment.said.at(-1)?.by.agent === true && comment.said[0]?.by.agent === true;
	const [isReplying, setReplying] = useState(false);
	const isWriting = isReplying || isQuestion;
	const join = held.can.join;
	const isAnswered = comment.said.at(-1)?.by.agent === true;

	const reply = async (text: string): Promise<void> => {
		if (join !== undefined) {
			const { kind } = await action.run(async (context) => join.reply({ comment: comment.id, text }, context));

			if (kind === "done") {
				setReplying(false);
			}
		}
	};

	const resolve = async (): Promise<void> => {
		if (join !== undefined) {
			await action.run(async (context) => join.resolve({ comment: comment.id, resolved: true }, context));
			onClose();
		}
	};

	return (
		<Aside box={box} camera={camera} onClose={onClose} placed={placed}>
			{isAnswered && !isQuestion ? null : <About part={comment.part.name} screen={placed.screen} />}
			{comment.said.map(({ by, text, at }) => (
				<div className={styles["said"]} key={`${by.key} ${String(at)}`}>
					{people.isShared ? <Face people={people} who={by} /> : null}
					<div>
						<strong>{people.nameOf(by)}</strong>
						<p>{text}</p>
					</div>
				</div>
			))}
			{isGone ? <small>{t("partGone")}</small> : null}
			{comment.heard || comment.said.at(-1)?.by.agent === true ? null : (
				<small>{t(people.isShared ? "allSee" : "goesNext")}</small>
			)}
			<ErrorLine text={action.error} />
			{join !== undefined && isWriting ? (
				<Write
					isPending={action.pending}
					label={t(isQuestion ? "yourAnswer" : "reply")}
					onCancel={
						isQuestion
							? undefined
							: () => {
									setReplying(false);
								}
					}
					onWritten={reply}
				/>
			) : null}
			{join !== undefined && !isWriting ? (
				<div className={styles["acts"]}>
					<Button hierarchy="secondary" onClick={() => void resolve()} pending={action.pending}>
						{t("resolve")}
					</Button>
					<Button
						hierarchy="secondary"
						onClick={() => {
							setReplying(true);
						}}
					>
						{t("reply")}
					</Button>
				</div>
			) : null}
		</Aside>
	);
}

/** A new comment, before it is added. */
export function NewComment({
	draft,
	held,
	placed,
	camera,
	people,
	onAdded,
	onClose,
}: {
	readonly draft: Draft;
	readonly held: HeldMockup;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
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

	const add = async (text: string): Promise<void> => {
		const join = held.can.join;
		const id = crypto.randomUUID();
		const spot = { x: share(box.x + box.w, placed.w), y: share(box.y, placed.h) };

		if (join !== undefined) {
			const { kind } = await action.run(async (context) => join.comment({ id, screen, part, spot, text }, context));

			// Who closed it meanwhile, or began another comment, is not brought back to this one.
			if (kind === "done" && isHere.current) {
				onAdded(id);
			}
		}
	};

	return (
		<Aside box={box} camera={camera} onClose={onClose} placed={placed}>
			<About part={part.name} screen={placed.screen} />
			<ErrorLine text={action.error} />
			<Write
				isPending={action.pending}
				label={t("yourComment")}
				note={people.isShared ? t("onlyYou") : undefined}
				onCancel={onClose}
				onWritten={add}
			/>
		</Aside>
	);
}

function About({ part, screen }: { readonly part: string; readonly screen: Screen }): ReactNode {
	const { t } = useMessages(messages);

	return <small>{t("partOn", part || t("wholeScreen"), screen.option ?? screen.title)}</small>;
}

function Write({
	label,
	note,
	isPending,
	onWritten,
	onCancel,
}: {
	readonly label: string;
	readonly note?: string | undefined;
	readonly isPending: boolean;
	readonly onWritten: (text: string) => Promise<void>;
	readonly onCancel: (() => void) | undefined;
}): ReactNode {
	const { t } = useMessages(messages);
	const [text, setText] = useState("");
	const words = text.trim();

	const send = (): void => {
		if (words !== "") {
			void onWritten(words).then(() => {
				setText("");
			});
		}
	};

	return (
		<>
			<TextArea
				aria-label={label}
				autoFocus
				maxLength={4000}
				onKeyDown={(event: KeyboardEvent) => {
					if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
						event.preventDefault();
						send();
					}
				}}
				onValueChange={setText}
				placeholder={label}
				rows={2}
				value={text}
			/>
			{note === undefined ? null : <small>{note}</small>}
			<div className={styles["acts"]} data-end="">
				{onCancel === undefined ? null : (
					<Button hierarchy="secondary" onClick={onCancel}>
						{t("cancel")}
					</Button>
				)}
				<Button disabled={words === ""} hierarchy="primary" onClick={send} pending={isPending}>
					{t(label === t("yourComment") ? "add" : "reply")}
				</Button>
			</div>
		</>
	);
}

/** Stands beside the screen, wherever there is room for it, at its own size however far the canvas is. */
function Aside({
	box,
	placed,
	camera,
	onClose,
	children,
}: {
	readonly box: Box;
	readonly placed: PlacedScreen;
	readonly camera: Camera;
	readonly onClose: () => void;
	readonly children: ReactNode;
}): ReactNode {
	const aside = useRef<HTMLFieldSetElement>(null);
	useEscape(onClose);
	const zoom = useZoom(camera);
	const [size, setSize] = useState({ w: 250, h: 160 });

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
	const isRoomRight = right + size.w + EDGE <= window.w;
	const other = left >= EDGE ? left : Math.max(EDGE, window.w - size.w - EDGE);

	const at = {
		x: isRoomRight ? right : other,
		y: Math.max(EDGE, Math.min(top, window.h - size.h - EDGE)),
	};

	return (
		<fieldset
			className={styles["aside"]}
			data-aside=""
			ref={aside}
			style={{ left: (at.x - x) / zoom - placed.x, top: (at.y - y) / zoom - placed.y }}
		>
			{children}
		</fieldset>
	);
}

function share(part: number, whole: number): number {
	return Math.min(1, Math.max(0, part / whole));
}
