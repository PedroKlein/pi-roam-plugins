// The stops of the tour: what each plugin does that people miss, and where on the screen it is. The marked elements are
// named by the attributes the plugins put on their own; a stop whose element isn't there, or
// that has none in Guide, shows its words alone.
import type { Step } from "../contract.ts";
import type { PluginId } from "./catalog.ts";

export const TOUR = [
	"ask",
	"plan",
	"mockups",
	"guard",
	"annotate",
	"adhd",
	"tree",
] as const satisfies readonly PluginId[];

export type TourPlugin = (typeof TOUR)[number];

/** Where the label stands beside the ring. */
export type Side = "above" | "below" | "left" | "right";

const ANSWER = '[data-transcript-answer="final"] li';

/** The first of `points` that is on the screen is marked, so what comes last in the doing comes first in the list. */
export const STOPS = [
	{
		id: "explain",
		plugin: "ask",
		points: [
			{ at: "[data-ask-suggestion]", say: "askOn", side: "below" },
			{ at: '[data-ask-option="Redis"] [data-ask-explain]', say: "explainThis", side: "left" },
		],
	},
	{
		id: "look",
		plugin: "ask",
		points: [
			{ at: '[data-ask-pictures="all"] [data-ask-pick]', say: "pickThere", side: "left" },
			{ at: '[data-ask-show="all"]', say: "compareBoth", side: "below" },
			{ at: '[data-ask-details="Redis"]', say: "openDetails", side: "below" },
		],
	},
	{
		id: "choose",
		plugin: "ask",
		points: [
			{ at: "[data-ask-option-note]", say: "addNote", side: "left" },
			{ at: '[data-ask-option="Postgres"]', say: "pickOne", side: "left" },
		],
	},
	{
		id: "send",
		plugin: "ask",
		points: [{ at: "[data-ask-decide]", say: "handBack", side: "below" }],
	},
	{
		id: "plan",
		plugin: "plan",
		points: [
			{ at: "[data-plan-note]", say: "leaveNote", side: "above" },
			{ at: '[data-plan-step="old"] [aria-expanded="false"]', say: "openStep", side: "above" },
			{ at: "[data-plan-line] button", say: "openPlan", side: "above" },
		],
	},
	{
		id: "draw",
		plugin: "mockups",
		points: [
			{ at: '[data-mockup-pick="link"][aria-pressed="false"]', say: "pickPage", side: "above" },
			{ at: '[data-large] [data-screen="link"]', say: "pressPart", side: "below" },
			{ at: "[data-mockup-card] button", say: "openMockup", side: "above" },
		],
	},
	{
		id: "allow",
		plugin: "guard",
		points: [
			{ at: "[data-guard-ends]", say: "howLong", side: "above" },
			{ at: "[data-guard-session]", say: "forAWhile", side: "above" },
		],
	},
	{
		id: "deny",
		plugin: "guard",
		points: [
			{ at: "[data-guard-note]", say: "sayInstead", side: "above" },
			{ at: "[data-guard-deny]", say: "sayNo", side: "right" },
		],
	},
	{
		id: "mark",
		plugin: "annotate",
		points: [
			{ at: "[data-annotate-save]", say: "keepIt", side: "right" },
			{ at: '[data-annotate-ask="replace"]', say: "replaceIt", side: "above" },
			{ at: ANSWER, say: "selectWords", side: "left" },
		],
	},
	{
		id: "pinpoint",
		plugin: "annotate",
		points: [{ at: "[data-annotate-pinpoint]", say: "wholeBlocks", side: "above" }],
	},
	{
		id: "side",
		plugin: "adhd",
		points: [
			{ at: "[data-side-chat] [data-composer-field]", say: "writeHere", side: "above" },
			{ at: "[data-side-ask]", say: "askHere", side: "right" },
			{ at: ANSWER, say: "selectWords", side: "left" },
		],
	},
	{
		id: "later",
		plugin: "adhd",
		points: [
			{ at: "[data-later-strip]", say: "waitsHere", side: "above" },
			{ at: "[data-later]", say: "keepLater", side: "above" },
		],
	},
	{
		id: "desk",
		plugin: "adhd",
		points: [],
	},
	{
		id: "focus",
		plugin: "adhd",
		points: [],
	},
	{
		id: "tree",
		plugin: "tree",
		points: [
			{ at: "[data-tree-stay]", say: "goBack", side: "left" },
			{ at: '[data-tree-act="before"]', say: "sendAgain", side: "left" },
			{ at: "[data-tree-row]", say: "pressMessage", side: "below" },
			{ at: "[data-tree-open]", say: "openTree", side: "above" },
		],
	},
] as const satisfies readonly {
	readonly id: string;
	readonly plugin: TourPlugin;
	readonly points: readonly { readonly at: string; readonly say: string; readonly side: Side }[];
}[];

export type Stop = (typeof STOPS)[number];
export type Point = Stop["points"][number];

const ORDER: readonly Step[] = ["begin", "ask", "guard", "end"];

const NEEDED: Readonly<Record<TourPlugin, Step>> = {
	ask: "ask",
	plan: "guard",
	mockups: "guard",
	guard: "guard",
	annotate: "end",
	adhd: "end",
	tree: "end",
};

/** Whether the agent, now at `step`, has come as far as the stops of `plugin` need. */
export const isReached = (step: Step, plugin: TourPlugin): boolean =>
	ORDER.indexOf(step) >= ORDER.indexOf(NEEDED[plugin]);
