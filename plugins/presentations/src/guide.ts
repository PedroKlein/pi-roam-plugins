// What the agent reads before it makes slides: how a deck works, and how to make one worth listening to. It is asked for
// with a tool, so it costs nothing in a session that makes none.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { DeckKind } from "../contract.ts";
import { GOOD_SLIDES } from "./good-slides.ts";

const TOOL = (verb: string): string => agentTool(DeckKind.name, verb);

/** The prompt keeps only its first 120 characters. */
export const DECK_DESCRIPTION =
	"Presentations: make slides people comment on and present from here. Read this namespace's api first.";

/** `api()` shows these only up to 400 characters. How to make good slides comes with `look` instead. */
export const DECK_INSTRUCTIONS = [
	"For a new talk: 1. `make`. 2. `look({})` and print all of it: how to make good slides, and with what. 3.",
	"`look({ slide })`: finished slides near to yours. 4. `slide` for each, with its `notes`: print the answer, fix what",
	"is `wrong`. 5. `see` each, make the weakest better. 6. Every round ends with `show`.",
].join(" ");

const WORK = [
	`Make one deck for a talk with ${TOOL("make")}, then its slides one by one with ${TOOL("slide")}, in order. It opens ` +
		"by itself with the first slide. After that go on with the same deck: change its slides, add new ones, answer what " +
		`people say on it, and end each round with ${TOOL("show")}.`,
	'A slide is 1280 by 720 pixels and never scrolls. It is one `<section class="slide">` with your content in it. These ' +
		"classes are there on every slide, on top of the look's own:",
	[
		"- `slide`, with `tint`, `main` or `deep` for a coloured ground, and `ends` (first at the top, last at the foot) or " +
			"`middle`. It has the margins already.",
		"- `h1` says the slide's claim, `h1.huge` for a cover or an ending. `h2`, `large`, `quiet`, `hot` (the main colour), " +
			"`number` (a large figure, `number huge` for the one that matters), `source` (a small line at the foot).",
		"- `columns` puts its children side by side, `wide-left` or `wide-right` for uneven ones, `topped` with a line over " +
			"each. `fill` takes the height that is left. `below` spaces a column's children.",
		"- `moments` for steps in time, `table.sides` for a comparison, with `ours` on the column you argue for.",
	].join("\n"),
	'Charts are drawn from numbers: `<div class="chart" data-chart="bar" data-series="4,8,6" data-labels="Mon,Tue,Wed">`, ' +
		'also `line` and `donut`, `;` between series, `data-unit="%"`. Icons are `<i data-icon="calendar"></i>`, any name ' +
		"from Lucide. Drawings, maps and diagrams are SVG of your own.",
	`${TOOL("slide")} answers what is wrong with what you made: cut off, too small, hard to read. Print that answer, and ` +
		`fix all of it before you go on. Then see every one of the slides yourself with ${TOOL("see")} (\`image(result.image)\`), ` +
		"not only a few, and make the weakest better. If this machine has no browser, say so once and check the HTML with more care.",
	'Give every part a person may talk about a `data-name` in plain words: `data-name="Chart"`. Comments hold on to it, so ' +
		"keep the names when you change a slide.",
	"Every slide has `notes`: what its speaker says, in short plain sentences to glance at, not to read out. Put there what " +
		"the slide doesn't say: the story, the pause, the question that will come and its answer. Nothing on a slide speaks to its speaker or to " +
		"whoever writes it (“say how it works if asked”, “add the figure here”): people see it.",
	`Comments come to you when people send them, with a message. Do them, then answer each with ${TOOL("reply")}. Leave ` +
		`alone what ${TOOL("read")} calls "not sent to you yet": people still talk about it. Never change what nobody spoke of.`,
];

const TASTE = [
	"Begin with the talk, not with slides. Who listens, what do they think now, and what should they do after? Write the " +
		"claims first, one sentence for each slide: read one after the other they are the whole argument. Then make a slide " +
		"for each. A claim that needs no slide is said, not shown.",
	"One slide, one thought. Its title is the claim in a sentence (“August loses the most”), never a topic " +
		"(“Overview”, “Results”). The rest of the slide is the proof of that sentence, and nothing else.",
	"Count on one to two minutes a slide. Ten minutes are six to nine slides. No agenda for a short talk, no slide that " +
		"only says “Questions?” or “Thank you”: end on what you want from them.",
	"It is read from the back of a room. Text has 26 px or more, sources 17 px, and a slide rarely more than forty words. " +
		"What doesn't fit goes to the notes or to a second slide, never into smaller type.",
	"Show the proof in the form it has. Amounts over time are a line, sizes beside each other are bars, one figure that " +
		"matters is a large number, a share is a hundred dots, an order is steps, a choice is a table, a place is a map. " +
		"Bullets are for what is truly a list. Draw the one thing you talk about in the main colour, the others in grey.",
	"The proof fills the slide. A title over a thin row of small text looks unfinished: draw the thing, make its figures " +
		"as large as they matter, give a comparison its bars, or join two thin slides into one. Room to breathe is around " +
		"the proof, not instead of it.",
	"Slides of one deck are relatives, not copies: the same margins, type and colours, but a layout made for each claim. " +
		"Change the ground for the cover, for one turn in the middle and for the ending, and leave the others quiet. Never " +
		"the same three boxes on every slide. Four seasons, three options or five steps are one slide that compares them, or " +
		"each a picture of its own, never one layout filled in again and again.",
	"Avoid what gives it away: a row of three cards with icons, small capitals above titles, purple gradients, a line " +
		"beside every heading, stock phrases (“unlock”, “seamless”), an emoji anywhere, everything centred.",
	"Only true numbers, with where they are from in `source`. What is your guess says so on the slide and in the notes. " +
		"Never make up a figure, a quote or a customer to fill a place: ask, or leave the place out.",
	"Give the deck its own main colour, one that fits its subject, unless it follows a design system.",
];

/** How to make slides, all of it. */
export const HOW_TO: string = [
	"# How a deck works",
	...WORK,
	"# Making it good",
	...TASTE,
	`# Finished slides, to begin from with \`${TOOL("look")}({ slide })\``,
	Object.keys(GOOD_SLIDES).join(", "),
].join("\n\n");
