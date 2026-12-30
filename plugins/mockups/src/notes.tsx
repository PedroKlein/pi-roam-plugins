// Sticky notes by people and Pi. Anyone who takes part can move one; its writer changes its words.
import { CloseSmallIcon, ErrorLine, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, type PointerEvent, type ReactNode, useRef, useState } from "react";
import type { People } from "../artifacts/web.tsx";
import type { Note } from "../contract.ts";
import { messages } from "../messages.ts";
import type { Camera } from "./camera.ts";
import type { PlacedSection } from "./layout.ts";
import styles from "./notes.module.css";
import type { HeldMockup } from "./screen-frame.tsx";

/** How far a press moves before it drags. */
export const DRAGGED = 4;

interface Shift {
	readonly x: number;
	readonly y: number;
}

export function SectionNotes({
	section,
	unit,
	children,
	...on
}: {
	readonly section: PlacedSection;
	readonly unit: number;
	readonly held: HeldMockup;
	readonly people: People;
	readonly camera: Camera;
	/** A note being written, last in the column. */
	readonly children?: ReactNode;
}): ReactNode {
	const { column, notes, moved } = section;

	return (
		<>
			<div className={styles["column"]} style={{ left: column.x, top: column.y, width: column.w }}>
				{notes.map((note) => (
					<Sticky {...on} key={note.id} note={note} section={section} unit={unit} />
				))}
				{children}
			</div>
			{moved.map((note) => (
				<Sticky {...on} key={note.id} note={note} section={section} unit={unit} />
			))}
		</>
	);
}

function Sticky({
	note,
	section,
	unit,
	held,
	people,
	camera,
}: {
	readonly note: Note;
	readonly section: PlacedSection;
	readonly unit: number;
	readonly held: HeldMockup;
	readonly people: People;
	readonly camera: Camera;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [isEditing, setEditing] = useState(false);
	const [shift, setShift] = useState<Shift>();
	const from = useRef<Shift>(undefined);
	const join = held.can.join;
	const isMine = note.by.key === people.me;
	const { spot } = note;

	const drop = async (element: HTMLElement): Promise<void> => {
		if (join === undefined || shift === undefined) {
			return;
		}

		const start =
			spot === undefined
				? { x: section.column.x, y: section.column.y + element.offsetTop }
				: { x: section.x + spot.x * unit, y: section.y + spot.y * unit };

		const put = { x: (start.x + shift.x - section.x) / unit, y: (start.y + shift.y - section.y) / unit };
		await action.overlap(async (context) => join.note({ id: note.id, spot: put }, context));
		setShift(undefined);
	};

	const move = (event: PointerEvent): void => {
		if (from.current !== undefined) {
			const { k } = camera.now();
			const by = { x: (event.clientX - from.current.x) / k, y: (event.clientY - from.current.y) / k };

			if (shift !== undefined || Math.hypot(by.x, by.y) * k > DRAGGED) {
				setShift(by);
			}
		}
	};

	if (isEditing) {
		return (
			<NoteText
				at={spot === undefined ? undefined : { left: section.x + spot.x * unit, top: section.y + spot.y * unit }}
				initial={note.text}
				onDone={(text) => {
					setEditing(false);

					if (text !== "" && text !== note.text && join !== undefined) {
						void action.overlap(async (context) => join.note({ id: note.id, text }, context));
					}
				}}
			/>
		);
	}

	return (
		<div
			className={styles["note"]}
			data-moving={shift === undefined ? undefined : ""}
			data-note={note.id}
			data-take={join === undefined ? undefined : ""}
			onLostPointerCapture={() => {
				from.current = undefined;
			}}
			onPointerDown={(event) => {
				event.stopPropagation();

				if (join !== undefined && event.button === 0 && !(event.target as Element).closest("[data-remove]")) {
					event.currentTarget.setPointerCapture(event.pointerId);
					from.current = { x: event.clientX, y: event.clientY };
				}
			}}
			onPointerMove={move}
			onPointerUp={(event) => {
				if (from.current !== undefined && shift === undefined && isMine) {
					setEditing(true);
				}

				from.current = undefined;
				void drop(event.currentTarget);
			}}
			role="note"
			style={
				{
					"--paper": paperOf(note, people),
					...(spot === undefined
						? undefined
						: { position: "absolute", left: section.x + spot.x * unit, top: section.y + spot.y * unit }),
					...(shift === undefined
						? undefined
						: { translate: `${String(shift.x)}px ${String(shift.y)}px`, zIndex: 4 }),
				} as CSSProperties
			}
		>
			<strong>{people.nameOf(note.by)}</strong>
			{isMine && join !== undefined ? (
				<button
					className={styles["words"]}
					onClick={() => {
						setEditing(true);
					}}
					title={t("editNote")}
					type="button"
				>
					{note.text}
				</button>
			) : (
				<p>{note.text}</p>
			)}
			<ErrorLine text={action.error} />
			{join === undefined || !(isMine || held.can.edit !== undefined) ? null : (
				<button
					aria-label={t("removeNote")}
					className={styles["remove"]}
					data-remove=""
					onClick={() => void action.overlap(async (context) => join.removeNote({ id: note.id }, context))}
					type="button"
				>
					<CloseSmallIcon />
				</button>
			)}
		</div>
	);
}

/** A note being written: kept when the person goes on with something else. */
export function NoteText({
	initial = "",
	at,
	onDone,
}: {
	readonly initial?: string;
	readonly at?: { readonly left: number; readonly top: number } | undefined;
	readonly onDone: (text: string) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const isLeft = useRef(false);

	const leave = (text: string): void => {
		if (!isLeft.current) {
			isLeft.current = true;
			onDone(text.trim());
		}
	};

	return (
		<div
			className={styles["note"]}
			onPointerDown={(event) => {
				event.stopPropagation();
			}}
			style={
				{ "--paper": MINE, ...(at === undefined ? undefined : { position: "absolute", ...at }) } as CSSProperties
			}
		>
			<strong>{t("you")}</strong>
			<textarea
				aria-label={t("yourNote")}
				// biome-ignore lint/a11y/noAutofocus: it opened because the person asked to write
				autoFocus
				defaultValue={initial}
				maxLength={4000}
				onBlur={(event) => {
					leave(event.currentTarget.value);
				}}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						leave(initial);
					} else if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
						event.preventDefault();
						leave(event.currentTarget.value);
					}
				}}
				rows={2}
			/>
		</div>
	);
}

const MINE = "light-dark(#fbeeb0, #4c431f)";
const PI = "light-dark(#d9e8ef, #223b47)";

function paperOf({ by }: Note, people: People): string {
	if (by.agent) {
		return PI;
	}

	return by.key === people.me
		? MINE
		: `color-mix(in oklab, ${people.colorOf(by)} 16%, var(--semantic-color-background-canvas))`;
}
