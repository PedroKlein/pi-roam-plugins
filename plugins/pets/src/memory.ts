// What each pet remembers: a few notes about its person, and its last talk with another pet. Only its person sees them.
import { Memories, type Memory } from "../contract.ts";
import { type PerPet, usePerPet } from "./per-pet.ts";

const DAY_MS = 24 * 3_600_000;
const NOTE_MAX = 160;
const TALK_MAX = 900;

const NOTES_MAX = 24;

const SECRET =
	/pass(?:word|code|phrase|wd)|senha|secret|segredo|token|api.?key|private key|credential|(?=\S*\d)[\w+/=-]{20,}/i;

/** Whether `text` may hold something nobody should write down. */
export function isSecret(text: string): boolean {
	return SECRET.test(text);
}

export interface Remembering {
	readonly notesOf: (pet: string) => Memory["notes"];
	/** Everything, in words for a model; the notes come first. */
	readonly toldOf: (pet: string) => readonly string[];
	/** Keeps a note, unless it looks like a secret. */
	readonly remember: (pet: string, text: string) => void;
	/** Forgets the notes `isGone` says, by their place. */
	readonly forget: (pet: string, isGone: (at: number) => boolean) => void;
	readonly forgetAll: (pet: string) => void;
	readonly talked: (pets: readonly string[], talk: string) => void;
	readonly move: PerPet<Memory>["move"];
}

export function useMemories(): Remembering {
	const { of, change, forget, move } = usePerPet<Memory>(
		Memories,
		(pet) => ({ pet, notes: [] }),
		({ notes, talk }) => notes.length === 0 && talk === undefined,
	);

	return {
		notesOf: (pet) => of(pet).notes,
		toldOf: (pet) => {
			const { notes, talk } = of(pet);
			const told = notes.map(({ text, at }) => `${text} (${ago(at)})`);

			return talk === undefined ? told : [...told, `Your last talk with another pet: ${talk}`];
		},
		remember: (pet, text) => {
			if (isSecret(text)) {
				return;
			}

			const note = { text: text.slice(0, NOTE_MAX), at: Date.now() };

			change([pet], (before) => ({
				...before,
				notes: [...before.notes.filter((one) => one.text !== note.text), note].slice(-NOTES_MAX),
			}));
		},
		forget: (pet, isGone) => {
			change([pet], (before) => ({ ...before, notes: before.notes.filter((_note, at) => !isGone(at)) }));
		},
		forgetAll: forget,
		talked: (pets, talk) => {
			change(pets, (before) => ({ ...before, talk: talk.slice(0, TALK_MAX) }));
		},
		move,
	};
}

function ago(at: number): string {
	const days = Math.floor((Date.now() - at) / DAY_MS);

	return days === 0 ? "today" : `${String(days)} days ago`;
}
