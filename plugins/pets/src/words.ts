// The page's texts, and a pet's own.
import type { Messages, Translator } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import type { Pet } from "./pet.ts";

export type Words = typeof messages extends Messages<infer N, infer M> ? Translator<N, M> : never;

export function useWords(): Words {
	return useMessages(messages).t;
}

/** What `pet` says of `about`: always the same of the same. */
export function lineOf(pet: Pet, when: "ask" | "done" | "failed", about: string): string | undefined {
	const lines = pet.says?.[when] ?? [];
	const sum = Array.from(about).reduce((total, character) => total + (character.codePointAt(0) ?? 0), 0);

	return lines[sum % Math.max(1, lines.length)];
}
