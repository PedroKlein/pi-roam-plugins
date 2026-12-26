// The page side: a Notes button in the session composer's footer, the note editor that opens on a selected passage,
// and the paint on the passages that have a note.
import {
	Button,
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
} from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { type KeyboardEvent, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { messages } from "./messages.ts";
import { annotatePlugin } from "./plugin.ts";
import { dropNote, NOTE_KINDS, type Note, type NoteKind, notesIn, saveNote } from "./src/note.ts";
import styles from "./src/notes.module.css";
import { paintPassages, rangesOf, watchPassages } from "./src/passages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	composerPart(self, { slot: "footer", part: annotatePlugin.id("notes"), component: NotesButton });
});

/** Where a popover opens: an element, or the box of a passage on the page. */
type Anchor = Element | { readonly getBoundingClientRect: () => DOMRect };

/** The note being written: new or saved, where its editor opens, and the passage's ranges to paint meanwhile. */
interface Editing {
	readonly note: Note;
	readonly saved: boolean;
	readonly anchor: Anchor;
	readonly ranges: Range[];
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
	const editor = usePopup();
	const review = usePopup();

	const edit = useCallback(
		(next: Editing) => {
			setEditing(next);
			editor.onOpenChange(true);
		},
		[editor],
	);

	const stopEditing = useCallback(() => {
		editor.onOpenChange(false);
		setEditing(undefined);
	}, [editor]);

	const onPick = useEffectEvent((passage: Note, range: Range) => {
		const saved = notes.find(
			(note) => note.row === passage.row && note.start === passage.start && note.end === passage.end,
		);

		const rect = range.getBoundingClientRect();

		edit({
			note: saved ?? passage,
			saved: saved !== undefined,
			anchor: { getBoundingClientRect: () => rect },
			ranges: [range],
		});
	});

	useEffect(
		() =>
			scope === null
				? undefined
				: watchPassages(scope, ({ passage, range }) => {
						onPick({ ...passage, id: crypto.randomUUID(), kind: "comment", text: "" }, range);
					}),
		[scope],
	);

	useEffect(() => (scope === null ? undefined : paintPassages(scope, "pedroklein-annotate", notes)), [scope, notes]);

	useEffect(
		() =>
			scope === null || editing === undefined
				? undefined
				: paintPassages(scope, "pedroklein-annotate-picked", [editing.note]),
		[scope, editing],
	);

	function openSaved(note: Note) {
		review.onOpenChange(false);
		const ranges = scope === null ? undefined : rangesOf(scope, note);
		const first = ranges?.[0];
		first?.startContainer.parentElement?.scrollIntoView({ block: "center" });

		const anchor: Anchor =
			first === undefined
				? (host?.querySelector("button") ?? document.body)
				: { getBoundingClientRect: () => first.getBoundingClientRect() };

		edit({ note, saved: true, anchor, ranges: ranges ?? [] });
	}

	return (
		<>
			<span className={styles["contents"]} ref={setHost}>
				<Review
					drop={(note) => {
						dropNote(actions, note.id);
					}}
					notes={notes}
					open={openSaved}
					popup={review}
				/>
			</span>
			{editing === undefined ? null : (
				<Editor
					editing={editing}
					key={editing.note.id}
					onCancel={stopEditing}
					onDrop={() => {
						dropNote(actions, editing.note.id);
						stopEditing();
					}}
					onSave={(note) => {
						saveNote(
							actions,
							note,
							t("label", t(note.kind), preview(note.kind === "remove" ? note.quote : note.text)),
						);

						stopEditing();
					}}
					popup={{
						...editor,
						onOpenChange: (open) => {
							if (open) {
								editor.onOpenChange(true);
							} else {
								stopEditing();
							}
						},
					}}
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

function Editor(props: {
	readonly editing: Editing;
	readonly popup: Popup;
	readonly onSave: (note: Note) => void;
	readonly onDrop: () => void;
	readonly onCancel: () => void;
}) {
	const { editing, popup } = props;
	const { t } = useMessages(messages);
	const [kind, setKind] = useState<NoteKind>(editing.note.kind);
	const [text, setText] = useState(editing.note.text);
	const field = useRef<HTMLTextAreaElement>(null);
	const ready = kind === "remove" || text.trim() !== "";

	const save = () => {
		if (ready) {
			props.onSave({ ...editing.note, kind, text: text.trim() });
		}
	};

	const keys = (event: KeyboardEvent) => {
		if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			save();
		}
	};

	return (
		<Popover.Root popup={popup}>
			<Popover.Portal>
				<Popover.Positioner align="start" anchor={editing.anchor} side="bottom" sideOffset={6}>
					<Popover.Popup className={styles["editor"]} data-annotate-editor="" initialFocus={field}>
						<q className={styles["quote"]}>{editing.note.quote}</q>
						<SegmentedControl.Root<NoteKind>
							aria-label={t("kind")}
							density="compact"
							onValueChange={(value) => {
								const next = value[0];
								if (next !== undefined) {
									setKind(next);
								}
							}}
							value={[kind]}
						>
							{NOTE_KINDS.map((each) => (
								<SegmentedControl.Item data-annotate-kind={each} key={each} value={each}>
									{t(each)}
								</SegmentedControl.Item>
							))}
						</SegmentedControl.Root>
						<TextArea
							aria-label={t("note")}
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
							<Button density="compact" hierarchy="secondary" onClick={props.onCancel}>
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
				render={<Button density="compact" hierarchy="tertiary" iconStart={<ChatBubbleIcon />} />}
			>
				{props.notes.length === 0 ? null : props.notes.length}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner align="start" side="top" sideOffset={6}>
					<Popover.Popup className={styles["review"]} data-annotate-review="">
						<Popover.Title className={styles["empty"]}>{t("notesTitle")}</Popover.Title>
						{props.notes.length === 0 ? <p className={styles["empty"]}>{t("noNotes")}</p> : null}
						{props.notes.map((note) => (
							<div className={styles["row"]} key={note.id}>
								<button
									aria-label={t("edit", preview(note.quote))}
									className={styles["open"]}
									onClick={() => {
										props.open(note);
									}}
									type="button"
								>
									<q className={styles["quote"]}>{note.quote}</q>
									<span className={styles["ask"]}>
										<b>{t(note.kind)}</b>
										{note.text === "" ? null : ` ${note.text}`}
									</span>
								</button>
								<IconButton
									aria-label={t("drop", preview(note.quote))}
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

function sameNotes(a: readonly Note[], b: readonly Note[]): boolean {
	return a.length === b.length && a.every((note, index) => JSON.stringify(note) === JSON.stringify(b[index]));
}

function preview(words: string): string {
	const characters = Array.from(words.replace(/\s+/g, " ").trim());

	return characters.length > 24 ? `${characters.slice(0, 24).join("")}…` : characters.join("");
}
