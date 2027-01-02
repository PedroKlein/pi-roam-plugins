// The page side: a Notes button in the session composer's footer, the note editor that opens on a selected passage,
// and the paint on the passages that have a note.
import {
	Button,
	Chip,
	Composer,
	type ComposerValue,
	IconButton,
	SegmentedControl,
	TextArea,
} from "@earendil-works/elanor-react";
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	ChatBubbleIcon,
	CloseSmallIcon,
	Popover,
	type Popup,
	useMe,
	useMessages,
	usePopup,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { type KeyboardEvent, useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { messages } from "./messages.ts";
import { annotatePlugin } from "./plugin.ts";
import { watchHold } from "./src/hold.ts";
import {
	dropNote,
	NOTE_KINDS,
	type Note,
	type NoteKind,
	noteInChip,
	notesIn,
	type Passage,
	saveNote,
	wordsOf,
} from "./src/note.ts";
import "./src/chips.css";
import styles from "./src/notes.module.css";
import { paintPassages, passageAt, type Picked, rangesOf, watchPassages } from "./src/passages.ts";
import { pinpoint } from "./src/pinpoint.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, { slot: "footer", part: annotatePlugin.id("notes"), component: NotesButton });
});

/** Where a popover opens: an element, or the box of a passage on the page. */
type Anchor = Element | { readonly getBoundingClientRect: () => DOMRect };

/** The note being written: new or saved, and where its editor opens. */
interface Editing {
	readonly note: Note;
	readonly saved: boolean;
	readonly anchor: Anchor;
}

/** A passage just selected, waiting for what its note asks. */
interface Selected {
	readonly picked: Picked;
	readonly anchor: Anchor;
}

function NotesButton({ where }: ComposerButtonProps) {
	const me = useMe();
	if (me?.kind !== "person" || where.session === undefined || where.conversation === undefined) {
		return null;
	}

	return <Notes key={`${where.session}/${where.conversation}`} />;
}

function Notes() {
	const { t } = useMessages(messages);
	const actions = Composer.useActions();
	const notes = Composer.useValue((value: ComposerValue) => notesIn(value), sameNotes);
	const [host, setHost] = useState<HTMLSpanElement | null>(null);
	const scope = host?.closest<HTMLElement>("[data-attach-drop]") ?? null;
	const [editing, setEditing] = useState<Editing>();
	const [selected, setSelected] = useState<Selected>();
	const editor = usePopup();
	const bar = usePopup();
	const review = usePopup();

	const edit = (next: Editing) => {
		setEditing(next);
		editor.onOpenChange(true);
	};

	const stopEditing = () => {
		editor.onOpenChange(false);
		setEditing(undefined);
	};

	const noteOn = (passage: Passage, anchor: Anchor, kind?: NoteKind) => {
		const saved = notes.find(
			(note) => note.row === passage.row && note.start === passage.start && note.end === passage.end,
		);

		edit({
			note: {
				...(saved ?? { ...passage, id: crypto.randomUUID(), kind: "comment", text: "" }),
				...(kind === undefined ? {} : { kind }),
			},
			saved: saved !== undefined,
			anchor,
		});
	};

	const onPick = useEffectEvent(noteOn);

	const onSelect = useEffectEvent((picked: Picked) => {
		const rect = picked.range.getBoundingClientRect();

		// After the click that ends the drag: a popover still open takes it as a click outside and closes.
		setTimeout(() => {
			setSelected({ picked, anchor: { getBoundingClientRect: () => rect } });
			bar.onOpenChange(true);
		});
	});

	useEffect(
		() =>
			scope === null
				? undefined
				: watchPassages(scope, (picked) => {
						onSelect(picked);
					}),
		[scope],
	);

	const [sticky, setSticky] = useState(false);
	const [held, setHeld] = useState(false);
	const [target, setTarget] = useState<Element>();
	const pointer = useRef<Node | null>(null);
	const steering = sticky && editing === undefined;
	const pinning = (sticky || held) && scope !== null;

	useEffect(() => watchHold(window, setHeld), []);

	useEffect(() => {
		if (scope === null) {
			return undefined;
		}

		const track = (event: PointerEvent) => {
			pointer.current = event.target as Node | null;
		};

		scope.addEventListener("pointermove", track, true);

		return () => {
			scope.removeEventListener("pointermove", track, true);
		};
	}, [scope]);

	useEffect(() => {
		if (!pinning) {
			return undefined;
		}

		const stop = pinpoint(
			scope,
			{ keys: steering, ...(pointer.current === null ? {} : { at: pointer.current }) },
			{
				target: setTarget,
				pick: ({ passage }, block) => {
					onPick(passage, block);
				},
				exit: () => {
					setSticky(false);
				},
			},
		);

		return () => {
			stop();
			setTarget(undefined);
		};
	}, [pinning, steering, scope]);

	useEffect(() => {
		if (scope === null) {
			return undefined;
		}

		const written = editing?.note;
		const shown = written === undefined ? notes : [...notes.filter((note) => note.id !== written.id), written];

		const stops = NOTE_KINDS.map((kind) =>
			paintPassages(
				scope,
				`pedroklein-annotate-${kind}`,
				shown.filter((note) => note.kind === kind),
			),
		);

		return () => {
			for (const stop of stops) {
				stop();
			}
		};
	}, [scope, notes, editing?.note]);

	function openSaved(note: Note, from?: Element) {
		review.onOpenChange(false);
		const first = scope === null ? undefined : rangesOf(scope, note)?.[0];
		if (from === undefined) {
			first?.startContainer.parentElement?.scrollIntoView({ block: "center" });
		}

		const anchor: Anchor =
			from ??
			(first === undefined
				? (host?.querySelector("button") ?? document.body)
				: { getBoundingClientRect: () => first.getBoundingClientRect() });

		edit({ note, saved: true, anchor });
	}

	const onHighlightClick = useEffectEvent((event: MouseEvent) => {
		if (scope === null || document.getSelection()?.isCollapsed === false) {
			return;
		}

		const note = passageAt(scope, notes, event.clientX, event.clientY);
		if (note !== undefined) {
			event.preventDefault();
			event.stopPropagation();
			openSaved(note);
		}
	});

	useEffect(() => {
		if (scope === null || pinning) {
			return undefined;
		}

		const click = (event: MouseEvent) => {
			onHighlightClick(event);
		};

		scope.addEventListener("click", click, true);

		return () => {
			scope.removeEventListener("click", click, true);
		};
	}, [scope, pinning]);

	const chips = useChipHosts(scope);

	return (
		<>
			<span className={styles["contents"]} ref={setHost}>
				<IconButton
					aria-label={t("pinpoint")}
					aria-pressed={sticky}
					className={`${styles["foot"] ?? ""} ${sticky ? (styles["on"] ?? "") : ""}`}
					data-annotate-pinpoint={sticky ? "on" : "off"}
					density="compact"
					hierarchy="tertiary"
					onClick={() => {
						setSticky(!sticky);
						if (!sticky) {
							actions.blur();
						}
					}}
					title={t("pinpointHint")}
				>
					<ViewAgendaIcon />
				</IconButton>
				<Review
					drop={(note) => {
						dropNote(actions, note.id);
					}}
					notes={notes}
					open={openSaved}
					popup={review}
				/>
			</span>
			{chips.map(({ host: chip, note }) => (
				<NoteChip
					drop={(dropped) => {
						dropNote(actions, dropped.id);
					}}
					host={chip}
					key={note.id}
					note={note}
					open={openSaved}
				/>
			))}
			{pinning && target !== undefined ? <Outline block={target} /> : null}
			{selected === undefined ? null : (
				<SelectionBar
					anchor={selected.anchor}
					onPick={(kind) => {
						bar.onOpenChange(false);
						noteOn(selected.picked.passage, selected.anchor, kind);
					}}
					popup={bar}
				/>
			)}
			{editing === undefined ? null : (
				<Editor
					editing={editing}
					key={editing.note.id}
					onCancel={stopEditing}
					onDrop={() => {
						dropNote(actions, editing.note.id);
						stopEditing();
					}}
					onKind={(kind) => {
						setEditing({ ...editing, note: { ...editing.note, kind } });
					}}
					onSave={(note) => {
						saveNote(
							actions,
							note,
							t("label", t(note.kind), preview(note.kind === "remove" ? wordsOf(note) : note.text)),
						);

						stopEditing();
					}}
					popup={editor}
				/>
			)}
		</>
	);
}

const HINTS = {
	comment: "commentHint",
	replace: "replaceHint",
	remove: "removeHint",
	question: "questionHint",
} as const satisfies Record<NoteKind, string>;

/** What a note on the selected passage may ask, above it; the selection and the focus stay as they are. */
function SelectionBar(props: {
	readonly anchor: Anchor;
	readonly popup: Popup;
	readonly onPick: (kind: NoteKind) => void;
}) {
	const { t } = useMessages(messages);

	return (
		<Popover.Root popup={props.popup}>
			<Popover.Portal>
				<Popover.Positioner align="start" anchor={props.anchor} side="top" sideOffset={6}>
					<Popover.Popup
						aria-label={t("kind")}
						className={styles["bar"]}
						data-annotate-bar=""
						finalFocus={false}
						initialFocus={false}
					>
						{NOTE_KINDS.map((kind) => (
							<Button
								className={styles["choice"]}
								data-annotate-ask={kind}
								density="compact"
								hierarchy="tertiary"
								key={kind}
								onClick={() => {
									props.onPick(kind);
								}}
							>
								<span className={`${styles["kind"] ?? ""} ${styles["dot"] ?? ""}`} data-kind={kind} />
								{t(kind)}
							</Button>
						))}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

function Editor(props: {
	readonly editing: Editing;
	readonly popup: Popup;
	readonly onKind: (kind: NoteKind) => void;
	readonly onSave: (note: Note) => void;
	readonly onDrop: () => void;
	readonly onCancel: () => void;
}) {
	const { editing, popup } = props;
	const { t } = useMessages(messages);
	const { kind } = editing.note;
	const [text, setText] = useState(editing.note.text);
	const field = useRef<HTMLTextAreaElement>(null);
	const ready = kind === "remove" || text.trim() !== "";

	const save = () => {
		if (ready) {
			props.onSave({ ...editing.note, text: text.trim() });
		}
	};

	const onOpenChange: Popup["onOpenChange"] = (open, details) => {
		if (open) {
			popup.onOpenChange(true, details);
		} else if (ready && !(details?.event instanceof window.KeyboardEvent)) {
			save();
		} else {
			props.onCancel();
		}
	};

	const keys = (event: KeyboardEvent) => {
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			save();
		}
	};

	return (
		<Popover.Root popup={{ ...popup, onOpenChange }}>
			<Popover.Portal>
				<Popover.Positioner align="start" anchor={editing.anchor} side="bottom" sideOffset={6}>
					<Popover.Popup className={styles["editor"]} data-annotate-editor="" initialFocus={field}>
						<SegmentedControl.Root<NoteKind>
							aria-label={t("kind")}
							className={styles["kinds"]}
							density="compact"
							onValueChange={(value) => {
								const next = value[0];
								if (next !== undefined) {
									props.onKind(next);
								}
							}}
							value={[kind]}
						>
							{NOTE_KINDS.map((each) => (
								<SegmentedControl.Item
									className={styles["kind"]}
									data-annotate-kind={each}
									data-kind={each}
									key={each}
									value={each}
								>
									{t(each)}
								</SegmentedControl.Item>
							))}
						</SegmentedControl.Root>
						<Quoted note={editing.note} />
						<TextArea
							aria-label={t("note")}
							className={styles["field"]}
							onFocus={(event) => {
								event.currentTarget.setSelectionRange(text.length, text.length);
							}}
							onKeyDown={keys}
							onValueChange={(value) => {
								setText(value);
							}}
							placeholder={t(HINTS[kind])}
							ref={field}
							rows={3}
							value={text}
						/>
						<div className={styles["actions"]}>
							{editing.saved ? (
								<Button density="compact" hierarchy="tertiary" onClick={props.onDrop} semantic="negative">
									{t("delete")}
								</Button>
							) : null}
							{ready && !editing.saved ? <span className={styles["keeps"]}>{t("keeps")}</span> : null}
							<Button density="compact" hierarchy="tertiary" onClick={props.onCancel}>
								{t("cancel")}
							</Button>
							<Button
								data-annotate-save=""
								density="compact"
								disabled={!ready}
								hierarchy="primary"
								onClick={save}
							>
								{t("save")}
							</Button>
						</div>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

function Quoted({ note }: { readonly note: Note }) {
	return (
		<q className={styles["quote"]}>
			{note.around?.before}
			<b>{wordsOf(note)}</b>
			{note.around?.after}
		</q>
	);
}

function Tag({ kind }: { readonly kind: NoteKind }) {
	const { t } = useMessages(messages);

	return (
		<b className={`${styles["kind"] ?? ""} ${styles["tag"] ?? ""}`} data-kind={kind}>
			{t(kind)}
		</b>
	);
}

function Review(props: {
	readonly notes: readonly Note[];
	readonly popup: Popup;
	readonly open: (note: Note) => void;
	readonly drop: (note: Note) => void;
}) {
	const { t } = useMessages(messages);

	return (
		<Popover.Root popup={props.popup}>
			<Popover.Trigger
				aria-label={t("notes", props.notes.length)}
				data-annotate-notes={props.notes.length}
				render={
					<Button
						className={styles["foot"]}
						density="compact"
						hierarchy="tertiary"
						iconStart={<ChatBubbleIcon />}
					/>
				}
			>
				{props.notes.length === 0 ? null : props.notes.length}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="top" sideOffset={6}>
					<Popover.Popup className={styles["review"]} data-annotate-review="">
						<Popover.Title className={styles["title"]}>{t("notesTitle")}</Popover.Title>
						{props.notes.length === 0 ? <p className={styles["empty"]}>{t("noNotes")}</p> : null}
						{props.notes.map((note) => (
							<div className={styles["row"]} key={note.id}>
								<button
									aria-label={t("edit", preview(wordsOf(note)))}
									className={styles["open"]}
									onClick={() => {
										props.open(note);
									}}
									type="button"
								>
									<Tag kind={note.kind} />
									<span className={styles["said"]}>
										{note.text === "" ? null : <span className={styles["ask"]}>{note.text}</span>}
										<Quoted note={note} />
									</span>
								</button>
								<IconButton
									aria-label={t("drop", preview(wordsOf(note)))}
									density="compact"
									hierarchy="tertiary"
									onClick={() => {
										props.drop(note);
									}}
								>
									<CloseSmallIcon />
								</IconButton>
							</div>
						))}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

/** A note's chip in the message box and the note it holds. */
interface ChipHost {
	readonly host: HTMLElement;
	/** The chip's id, which holds the note. */
	readonly id: string;
	readonly note: Note;
}

/** The chips of the notes in the message box in `scope`, found again whenever the message box changes. */
function useChipHosts(scope: HTMLElement | null): readonly ChipHost[] {
	const [hosts, setHosts] = useState<readonly ChipHost[]>([]);

	useEffect(() => {
		const box = scope?.querySelector("[data-message]");
		if (box === null || box === undefined) {
			return undefined;
		}

		const find = () => {
			const found: ChipHost[] = [];
			for (const host of box.querySelectorAll<HTMLElement>("[data-chip-id]")) {
				const id = host.dataset["chipId"] ?? "";
				const note = noteInChip(id);
				if (note !== undefined) {
					found.push({ host, id, note });
				}
			}

			setHosts((before) =>
				before.length === found.length &&
				before.every((each, index) => each.host === found[index]?.host && each.id === found[index].id)
					? before
					: found,
			);
		};

		find();
		const observer = new MutationObserver(find);
		observer.observe(box, { childList: true, subtree: true });

		return () => {
			observer.disconnect();
		};
	}, [scope]);

	return hosts.filter(({ host }) => host.isConnected);
}

/** A note's own chip, drawn in place of the paste chip that carries it: what it asks, its text (or its passage), Remove. */
function NoteChip(props: {
	readonly host: HTMLElement;
	readonly note: Note;
	readonly open: (note: Note, from: Element) => void;
	readonly drop: (note: Note) => void;
}) {
	const { host, note } = props;
	const { t } = useMessages(messages);

	return createPortal(
		<Chip.Root
			className={`${styles["kind"] ?? ""} ${styles["chip"] ?? ""}`}
			data-annotate-chip={note.kind}
			data-kind={note.kind}
			density="compact"
			onPointerDown={(event) => {
				event.preventDefault();
				event.stopPropagation();
			}}
			variant="outline"
		>
			<button
				aria-label={t("edit", preview(wordsOf(note)))}
				className={styles["chipOpen"]}
				onClick={(event) => {
					event.stopPropagation();
					props.open(note, host);
				}}
				type="button"
			>
				<Chip.Label className={styles["chipKind"]}>{t(note.kind)}</Chip.Label>
				<Chip.Label>{note.text === "" ? wordsOf(note) : note.text}</Chip.Label>
			</button>
			<Chip.Remove
				aria-label={t("drop", preview(wordsOf(note)))}
				onClick={(event) => {
					event.stopPropagation();
					props.drop(note);
				}}
			/>
		</Chip.Root>,
		host,
	);
}

/** A frame around the Pinpoint target, kept on it while the transcript scrolls. */
function Outline({ block }: { readonly block: Element }) {
	const frame = useRef<HTMLDivElement>(null);

	useEffect(() => {
		let next = 0;

		const place = () => {
			const box = block.getBoundingClientRect();
			const style = frame.current?.style;
			if (style !== undefined) {
				style.transform = `translate(${String(box.left - 4)}px, ${String(box.top - 2)}px)`;
				style.width = `${String(box.width + 8)}px`;
				style.height = `${String(box.height + 4)}px`;
			}

			next = requestAnimationFrame(place);
		};

		place();

		return () => {
			cancelAnimationFrame(next);
		};
	}, [block]);

	return createPortal(
		<div aria-hidden className={styles["outline"]} data-annotate-target="" ref={frame} />,
		document.body,
	);
}

function sameNotes(a: readonly Note[], b: readonly Note[]): boolean {
	return a.length === b.length && a.every((note, index) => JSON.stringify(note) === JSON.stringify(b[index]));
}

function preview(words: string): string {
	const characters = Array.from(words.replace(/\s+/g, " ").trim());

	return characters.length > 24 ? `${characters.slice(0, 24).join("")}…` : characters.join("");
}
