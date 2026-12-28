// The orders a pet understands by itself, at once and without a model.
import type { Act, Place } from "../contract.ts";
import { isSame, type Pet } from "./pet.ts";
import { RUN, trickOf } from "./tricks.ts";

const POLITE =
	/\b(?:please|now|hey|ok|okay|for a (?:while|bit|moment)|can you|could you|will you|go and|a bit|for me|then|little one)\b/g;

const PLACES: readonly (readonly [RegExp, Place])[] = [
	[
		/^(?:come|get|go|jump|hop|walk)? ?(?:over )?(?:here|over|to me|(?:in|on)?to (?:my|the|this) (?:session|window|chat box|message box|box|editor|prompt)(?: window)?)$/,
		"box",
	],
	[/^(?:come|come back|come on)$/, "box"],
	[/^(?:come|go)? ?(?:sit|stand|stay|walk)? ?(?:down )?(?:here )?(?:next to|beside|near|by|with|close to) me$/, "box"],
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
	[/^(?:stay|wait|don't move|stand still|stay (?:here|there|put)|freeze)$/, "stay"],
	[/^(?:stop(?: it| that| running)?|(?:that's )?enough)$/, "done"],
	[/^(?:do (?:what|whatever|as) you (?:like|want)|walk about|you're free|be free|go play|off you go|free)$/, "free"],
	[/^(?:good ?night|sleep for an hour|go to (?:sleep|bed)|sleep|be quiet|quiet|shush)$/, "asleep"],
	[/^(?:wake(?: up)?|good morning)$/, "awake"],
];

const PETTED =
	/^(?:good (?:boy|girl|dog|cat|pet|job|one)|pet pet|pets?|there there|i love you|love you|cuddles?|hugs?|pat pat|<3|❤️?)$/;

const TAKEN_OFF = /^(?:take off (.+)|(?:take|remove|lose|drop) (.+?)(?: off)?|(.+) off)$/;
const PUT_ON = /^(?:put on (.+)|(?:put|wear) (.+?)(?: back)?(?: on)?(?: again)?)$/;

const LASTS =
	/^(.+?) for (?:about |another |the next )?(\d+|an?|one|two|three|four|five|ten|twenty|thirty|half an) ?(s|m|h)(?:ec(?:ond)?s?|in(?:ute)?s?|(?:ou)?rs?)?$/;

const NUMBERS: Partial<Record<string, number>> = {
	two: 2,
	three: 3,
	four: 4,
	five: 5,
	ten: 10,
	twenty: 20,
	thirty: 30,
	"half an": 0.5,
};

const SECONDS: Partial<Record<string, number>> = { s: 1, m: 60, h: 3600 };
const LONGEST_S = 12 * 3600;
const RUNS = /^(?:go |keep )?(?:(?:for )?a )?(?:run|running|jog|jogging)(?: around| about| back and forth| laps)?$/;

const VISIT =
	/^(?:go |come |run )?(?:over )?(?:to|visit|greet|meet|see|annoy|poke|bother|tease|hug|wake|play with|say (?:hi|hello) to|(?:sit |stand |sleep )?(?:next to|beside|with|by|near)) (.+)$/;

const TALK = /^(?:go )?(?:and )?(?:talk|speak|chat|have a (?:chat|talk|word)) (?:to|with) (.+?)(?: about (.+))?$/;

const FORGET = /^forget (?:about |how to (?:do )?)?(?:the |your |that )?(.+?)(?: trick)?$/;
const HATS = ["hat", "cap", "crown", "brim", "helmet"];

/** What `pet` does when it is told `text` beside `others`, by name; `undefined` when it takes more to understand. */
export function orderIn(text: string, pet: Pet, others: readonly string[]): readonly Act[] | "petted" | undefined {
	const parts = text
		.toLowerCase()
		.replaceAll(/\b(go|come) and\b/g, "$1")
		.split(/\s*(?:,|\.|!|\?|\band then\b|\bthen\b|\band\b(?! sit| stand| stay| hide))\s*/)
		.map((part) =>
			part.replaceAll(new RegExp(`\\b${escaped(pet.name.toLowerCase())}\\b`, "g"), "").replaceAll(POLITE, ""),
		)
		.map((part) => part.replaceAll(/\s+/g, " ").trim())
		.filter((part) => part !== "");

	if (parts.length === 1 && PETTED.test(parts[0] ?? "")) {
		return "petted";
	}

	const acts = parts.map((part) => actForIn(part, pet, others));

	return acts.length > 0 && acts.every((act) => act !== undefined) ? acts.flat() : undefined;
}

/** As `actIn`, also for a time: "run for ten minutes". */
function actForIn(part: string, pet: Pet, others: readonly string[]): readonly Act[] | undefined {
	const [, what = part, many = "", unit = ""] = LASTS.exec(part) ?? [];
	const acts = actIn(what, pet, others);
	const last = acts?.at(-1);

	if (many === "" || acts === undefined || last === undefined) {
		return acts;
	}

	const seconds = (NUMBERS[many] ?? (Number.parseInt(many, 10) || 1)) * (SECONDS[unit] ?? 1);

	return [...acts.slice(0, -1), { ...last, for: Math.min(LONGEST_S, Math.max(1, seconds)) }];
}

function actIn(part: string, pet: Pet, others: readonly string[]): readonly Act[] | undefined {
	const sits = /\bsit\b/.test(part) ? [{ trick: "sit" }] : [];
	const forget = pet.tricks?.find(({ name }) => isSame(name, FORGET.exec(part)?.[1] ?? ""))?.name;

	if (forget !== undefined) {
		return [{ forget }];
	}

	const [, partner = "", about] = TALK.exec(part) ?? [];
	const heard = others.find((name) => isSame(name, partner));

	if (heard !== undefined) {
		return [{ visit: heard, ...(about === undefined ? {} : { about }) }];
	}

	const visit = others.find((name) => isSame(name, VISIT.exec(part)?.[1] ?? ""));

	if (visit !== undefined) {
		return [{ visit }, ...sits];
	}

	if (RUNS.test(part)) {
		return [{ trick: RUN }];
	}

	const worn = wornIn(part, pet);

	if (worn !== undefined) {
		return [worn];
	}

	const [, trick = ""] = /^(?:do )?(?:a |an |the |your )?(.+?)(?: trick| down| again)?$/.exec(part) ?? [];

	if (trickOf(pet, trick) !== undefined) {
		return [{ trick }];
	}

	const be = STATES.find(([words]) => words.test(part))?.[1];

	if (be !== undefined) {
		return [{ be }];
	}

	const go = PLACES.find(([words]) => words.test(part))?.[1];

	return go === undefined ? undefined : [{ go }, ...sits];
}

function wornIn(part: string, pet: Pet): Act | undefined {
	const isOff = TAKEN_OFF.test(part);
	const things: readonly (string | undefined)[] = (isOff ? TAKEN_OFF : PUT_ON).exec(part)?.slice(1) ?? [];
	const thing = things.find((one) => one !== undefined)?.replace(/^(?:your|the|that|my) /, "");

	if (thing === undefined || "sheet" in pet) {
		return undefined;
	}

	const words = HATS.includes(thing) ? HATS : [thing];
	const isAll = !isOff && /^(?:it|them|everything)$/.test(thing);

	const names = pet.parts
		.map(({ name }) => name)
		.filter((name) => isAll || words.some((word) => new RegExp(`\\b${escaped(word)}\\b`, "i").test(name)));

	const parts = [...new Set(names)];

	if (parts.length === 0) {
		return undefined;
	}

	return isOff ? { off: parts } : { on: parts };
}

function escaped(text: string): string {
	return text.replaceAll(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
