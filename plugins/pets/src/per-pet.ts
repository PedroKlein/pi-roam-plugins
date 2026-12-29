// What a person's preference holds for each of their pets, by the pet's id.
import type { JsonValue, Preference } from "@earendil-works/pi-roam/v1";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useRef, useState } from "react";

interface ForPet {
	[key: string]: JsonValue;
	pet: string;
}

export interface PerPet<T extends ForPet> {
	readonly of: (pet: string) => T;
	/** Changes what is there by now, which may be newer than what the page shows. */
	readonly change: (pets: readonly string[], how: (before: T) => T) => void;
	readonly forget: (pet: string) => void;
	/** The pet has another id from now on. */
	readonly move: (from: string, to: string) => void;
}

/** `blank` is what a pet has that nothing was saved for; what `isBlank` finds isn't saved. */
export function usePerPet<T extends ForPet>(
	preference: Preference<T[]>,
	blank: (pet: string) => T,
	isBlank: (one: T) => boolean,
): PerPet<T> {
	const [saved, save] = usePreference(preference);
	const saving = useAction();
	const [own, setOwn] = useState<{ readonly all: readonly T[]; readonly over: readonly T[] }>();
	// What was just said holds until it comes back saved.
	const all = own?.over === saved ? own.all : saved;
	const latest = useRef(all);

	useEffect(() => {
		latest.current = all;
	}, [all]);

	const find = (among: readonly T[], pet: string) => among.find((one) => one.pet === pet) ?? blank(pet);

	const set = (changed: readonly T[]) => {
		const others = latest.current.filter(({ pet }) => !changed.some((one) => one.pet === pet));
		const next = [...others, ...changed.filter((one) => !isBlank(one))];
		latest.current = next;
		setOwn({ all: next, over: saved });
		void saving.overlap(async (ctx) => save(next, ctx));
	};

	return {
		of: (pet) => find(all, pet),
		change: (pets, how) => {
			set(pets.map((pet) => how(find(latest.current, pet))));
		},
		forget: (pet) => {
			set([blank(pet)]);
		},
		move: (from, to) => {
			set([{ ...find(latest.current, from), pet: to }, blank(from)]);
		},
	};
}
