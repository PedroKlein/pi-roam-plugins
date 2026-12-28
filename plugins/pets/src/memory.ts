// What each pet remembers: a few notes about its person, and its last talk with another pet. Only its person sees them.
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useRef, useState } from "react";
import { Memories, type Memory } from "../contract.ts";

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
	/** The pet has another id from now on. */
	readonly move: (from: string, to: string) => void;
}

export function useMemories(): Remembering {
	const [saved, save] = usePreference(Memories);
	const saving = useAction();
	const [own, setOwn] = useState<{ readonly all: readonly Memory[]; readonly over: readonly Memory[] }>();
	const all = own?.over === saved ? own.all : saved;
	const latest = useRef(all);

	useEffect(() => {
		latest.current = all;
	}, [all]);

	const of = (pet: string): Memory => latest.current.find((one) => one.pet === pet) ?? { pet, notes: [] };

	const set = (changed: readonly Memory[]) => {
		const others = latest.current.filter(({ pet }) => !changed.some((one) => one.pet === pet));
		const next = [...others, ...changed.filter(({ notes, talk }) => notes.length > 0 || talk !== undefined)];
		latest.current = next;
		setOwn({ all: next, over: saved });
		void saving.overlap(async (ctx) => save(next, ctx));
	};

	const shownOf = (pet: string): Memory => all.find((one) => one.pet === pet) ?? { pet, notes: [] };

	return {
		notesOf: (pet) => shownOf(pet).notes,
		toldOf: (pet) => {
			const { notes, talk } = shownOf(pet);
			const told = notes.map(({ text, at }) => `${text} (${ago(at)})`);

			return talk === undefined ? told : [...told, `Your last talk with another pet: ${talk}`];
		},
		remember: (pet, text) => {
			if (isSecret(text)) {
				return;
			}

			const { notes, ...rest } = of(pet);
			const note = { text: text.slice(0, NOTE_MAX), at: Date.now() };
			const others = notes.filter((one) => one.text !== note.text);
			set([{ ...rest, notes: [...others, note].slice(-NOTES_MAX) }]);
		},
		forget: (pet, isGone) => {
			const { notes, ...rest } = of(pet);
			set([{ ...rest, notes: notes.filter((_note, at) => !isGone(at)) }]);
		},
		forgetAll: (pet) => {
			set([{ pet, notes: [] }]);
		},
		talked: (pets, talk) => {
			set(pets.map((pet) => ({ ...of(pet), talk: talk.slice(0, TALK_MAX) })));
		},
		move: (from, to) => {
			set([
				{ ...of(from), pet: to },
				{ pet: from, notes: [] },
			]);
		},
	};
}

function ago(at: number): string {
	const days = Math.floor((Date.now() - at) / DAY_MS);

	return days === 0 ? "today" : `${String(days)} days ago`;
}
