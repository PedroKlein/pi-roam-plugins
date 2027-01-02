// Which section each open bench shows: a card in the chat changes it too.
import { useSyncExternalStore } from "react";
import type { BenchId } from "../contract.ts";

export const SECTIONS = ["try", "update", "agents", "page", "ship"] as const;

export type Section = (typeof SECTIONS)[number];

const shown = new Map<BenchId, Section>();
const watching = new Set<() => void>();

export function showSection(bench: BenchId, section: Section): void {
	shown.set(bench, section);

	for (const changed of watching) {
		changed();
	}
}

export function useSection(bench: BenchId): Section {
	return useSyncExternalStore(
		(changed) => {
			watching.add(changed);

			return () => {
				watching.delete(changed);
			};
		},
		() => shown.get(bench) ?? "try",
	);
}
