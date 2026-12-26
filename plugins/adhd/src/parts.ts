// A note's words between the message box, the store and the page.
import type { ComposerValue } from "@earendil-works/elanor-react";
import type { JsonValue } from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import type { MentionChip } from "@earendil-works/pi-roam/v1/web/mentions";

interface Chip {
	readonly id: string;
	readonly label: string;
	readonly kind: string;
	readonly text?: string;
}

/** What the message box holds, as far as a note reads it. */
export type Written = ComposerValue<Chip | MentionChip>;

/** `value` as a note keeps it, or `undefined` while there is nothing to keep or a file is still uploading. */
export function toParts(value: Written): SendPart[] | undefined {
	if (value.some((part) => typeof part !== "string" && part.kind === "upload") || isBlank(value)) {
		return undefined;
	}

	return value.map((part) => {
		if (typeof part === "string") {
			return part;
		}

		if ("subject" in part) {
			return { kind: "mention", type: part.type, subject: part.subject, label: part.label };
		}

		const text = "text" in part ? (part.text ?? part.label) : part.label;

		return part.kind === "quote" ? `${text.replace(/^/gm, "> ")}\n\n` : text;
	});
}

/** `parts` as the message box takes them. */
export function toWritten(parts: readonly SendPart[]): (string | MentionChip)[] {
	return parts.map((part) =>
		typeof part === "string" ? part : { ...part, id: crypto.randomUUID(), subject: part.subject as JsonValue },
	);
}

/** `parts` as plain text. */
export function textOf(parts: readonly SendPart[]): string {
	return parts
		.map((part) => (typeof part === "string" ? part : `@${part.label}`))
		.join("")
		.trim();
}

/** The range of all of `value`: a chip counts as one character. */
export function allOf(value: Written): { readonly start: number; readonly end: number } {
	return { start: 0, end: value.reduce((sum, part) => sum + (typeof part === "string" ? part.length : 1), 0) };
}

function isBlank(value: Written): boolean {
	return value.every((part) => typeof part === "string" && part.trim() === "");
}
