// The orders a pet understands by itself, at once and without a model.
import type { Act, Place } from "../contract.ts";
import type { Pet } from "./pet.ts";
import { trickOf } from "./tricks.ts";

const POLITE = /\b(?:please|now|hey|ok|okay|can you|could you|will you|go and|a bit|for me|then|little one)\b/g;

const PLACES: readonly (readonly [RegExp, Place])[] = [
	[
		/^(?:come|get|go|jump|hop|walk)? ?(?:over )?(?:here|over|to me|(?:in|on)?to (?:my|the|this) (?:session|window|chat box|message box|box|editor|prompt)(?: window)?)$/,
		"box",
	],
	[/^(?:come|come back|come on)$/, "box"],
	[/^(?:go|come|walk|get)? ?(?:back )?(?:home|(?:to|in|into) the side ?bar|down)$/, "home"],
	[/^(?:go )?(?:and )?(?:sit|stand|stay|hide|walk|go)?(?: down)? ?(?:in|to|into) (?:the|a|your) corner$/, "corner"],
	[
		/^(?:climb|go|jump|get|walk|sit|hop)?(?: up)? ?(?:to|on|onto|up)? ?(?:the |my )?(?:sessions?(?: list)?|list|list of sessions|sessions in the side ?bar)$/,
		"sessions",
	],
	[
		/^(?:climb|go|get|jump)(?: all the way)?(?: up)?(?: to the)?(?: very)? (?:top|up|high|higher|as high as you can)$/,
		"top",
	],
	[/^climb(?: something| up| around)?$/, "top"],
	[
		/^(?:climb|go|jump|get|walk|sit|hop)(?: up)? (?:to|on|onto) (?:the|that|a|my) (?:chat|message|conversation|answer|card|code)$/,
		"chat",
	],
	[/^(?:go )?(?:explore|have a look around|look around the page|wander(?: around)?|go for a walk)$/, "around"],
];

const STATES: readonly (readonly [RegExp, NonNullable<Act["be"]>])[] = [
	[/^(?:stay|wait|don't move|stand still|stay (?:here|there|put)|freeze|stop)$/, "stay"],
	[/^(?:do (?:what|whatever|as) you (?:like|want)|walk about|you're free|be free|go play|off you go|free)$/, "free"],
	[/^(?:good ?night|sleep for an hour|go to (?:sleep|bed)|sleep|be quiet|quiet|shush)$/, "asleep"],
	[/^(?:wake(?: up)?|good morning)$/, "awake"],
];

const PETTED =
	/^(?:good (?:boy|girl|dog|cat|pet|job|one)|pet pet|pets?|there there|i love you|love you|cuddles?|hugs?|pat pat|<3|❤️?)$/;

/** What `pet` does when it is told `text`; `undefined` when it takes more to understand. */
export function orderIn(text: string, pet: Pet): readonly Act[] | "petted" | undefined {
	const parts = text
		.toLowerCase()
		.split(/\s*(?:,|\.|!|\band then\b|\bthen\b|\band\b(?! sit| stand| stay| hide))\s*/)
		.map((part) =>
			part.replaceAll(new RegExp(`\\b${escaped(pet.name.toLowerCase())}\\b`, "g"), "").replaceAll(POLITE, ""),
		)
		.map((part) => part.replaceAll(/\s+/g, " ").trim())
		.filter((part) => part !== "");

	if (parts.length === 1 && PETTED.test(parts[0] ?? "")) {
		return "petted";
	}

	const acts = parts.map((part) => actIn(part, pet));

	return acts.length > 0 && acts.every((act) => act !== undefined) ? acts.flat() : undefined;
}

function actIn(part: string, pet: Pet): readonly Act[] | undefined {
	const [, trick = ""] = /^(?:do )?(?:a |an |the |your )?(.+?)(?: trick| down| again)?$/.exec(part) ?? [];

	if (trickOf(pet, trick) !== undefined) {
		return [{ trick }];
	}

	const be = STATES.find(([words]) => words.test(part))?.[1];

	if (be !== undefined) {
		return [{ be }];
	}

	const go = PLACES.find(([words]) => words.test(part))?.[1];
	const sits = /\bsit\b/.test(part) ? [{ trick: "sit" }] : [];

	return go === undefined ? undefined : [{ go }, ...sits];
}

function escaped(text: string): string {
	return text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
