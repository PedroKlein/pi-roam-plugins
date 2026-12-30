// What the agent reads before it explains something: how an explainer works, and how to make one worth reading. It is
// asked for with a tool, so it costs nothing in a session that makes none.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { ExplainerKind } from "../contract.ts";
import { GOOD_PARTS } from "./good-parts.ts";

const TOOL = (verb: string): string => agentTool(ExplainerKind.name, verb);

/** The prompt keeps only its first 120 characters. */
export const EXPLAINER_DESCRIPTION =
	"Explainers: asked how something works, or to show it? Answer with this visual page, not text. Read its api first.";

/** `api()` shows these only up to 400 characters. How to explain well comes with `look` instead. */
export const EXPLAINER_INSTRUCTIONS = [
	"When someone wants to understand something: 1. Find out how it works, run it. 2. `make`. 3. `look({})`, print all of",
	"it. 4. `record` what you ran. 5. `part` for each, with `sources` or `recordings`: fix what is `wrong`. 6. `see` each.",
	"7. End with `show`. Asked about a part: a new `part` that `answers` the comment.",
].join(" ");

const WORK = [
	`Make one explainer for a subject with ${TOOL("make")}, then its parts one by one with ${TOOL("part")}, in the order one ` +
		"reads them. It opens by itself with the first part. End each round with " +
		`${TOOL("show")}, and say in the chat in two sentences what you ran and what you only read.`,
	"It grows with what the person wants to know. They point at anything in it and ask. That comes to you as a comment: " +
		`answer it with a new ${TOOL("part")} that has \`answers\` set to the comment's id. It opens right there, below what ` +
		"they pointed at. Make it as short as the question: one picture and two sentences. Never answer such a question only " +
		"in the chat, and don't redraw the part it is about, unless finding the answer shows that it was wrong: then correct it too. For something that isn't a question about " +
		`more, change the part and use ${TOOL("reply")}.`,
	"A part is as wide as its place, 340 to 860 pixels, and as high as its content: never fix its height, and let columns " +
		"wrap. Its `title` is drawn as its heading, so don't repeat it. These classes are there, on top of the look's own:",
	[
		"- `picture` around the drawing, `quiet`, `hot` (the main colour), `columns` (as many as fit), `box` (and `on`), " +
			"`key` with `<i>` for what colours mean. `stack` puts what is in it under each other, with space between.",
		"- `choose` around buttons with `aria-pressed`, for steps or a switch. A plain `input type=range` for a number.",
	].join("\n"),
	'Charts are drawn from numbers: `<div class="chart" data-chart="bar" data-series="4,8,6" data-labels="Mon,Tue,Wed">`, ' +
		'also `line` and `donut`. Icons are `<i data-icon="calendar"></i>`, any name from Lucide. Everything else is HTML, SVG ' +
		"and a script of your own. A script reads a recording as `data[id]`. It can load nothing of Pi's, and keeps nothing.",
	`Record instead of inventing. Write a small program that does the real thing and writes what happened to a JSON file, run ` +
		`it with your own shell tool, then keep the file with ${TOOL("record")}. It goes to the page without passing through you, so it can be ` +
		"long. Then draw from it: real steps, real times, real ids. A library or a server can be run too: a script of twenty " +
		"lines that uses it and prints what happens is nearly always possible. Only read where running would do harm.",
	"Every part says where it comes from: `recordings` for what you ran, `sources` for what you only read, with the lines. " +
		"Name every file and line it rests on, also for a recorded part and above all where its numbers stand. The person sees them below it and is told when they change, so " +
		"don't write there how you know it. If a part rests on what you know by yourself, say so in it.",
	'Give everything one may point at a `data-name` in plain words: `data-name="Save 5"`. That is what they ask about, also ' +
		"for the parts of an SVG. Keep the names when you change a part.",
	`${TOOL("part")} answers what is wrong with what you made. Print that answer, and fix all of it before you go on. Then ` +
		`see every part yourself with ${TOOL("see")} (\`image(result.image)\`), and make the weakest one better. If this machine ` +
		"has no browser, say so once and check the HTML with more care.",
];

const TASTE = [
	"Begin with what they would get wrong. What do they believe now, and what is truly so? The first part answers the " +
		"question they asked, whole and simple, so that one who stops there has understood something. The next ones go inside.",
	"Four to six parts at first. They will ask for the rest where they need it, and that is better than you guessing.",
	"One part, one idea, one picture. Its title is the idea as a sentence (“Each step is saved before the next one " +
		"starts”), never a topic (“Persistence”). Two or three sentences above the picture, none that repeat it.",
	"Let the picture have the form of the thing. Order is a path one steps through, time is lanes along one axis, what " +
		"holds what is boxes in boxes, a choice is the same picture twice with a switch, a cause is something to move and " +
		"see the effect. A row of cards with a title and a sentence is a list in disguise: at most one part may be that. Ask " +
		"what one would draw on a whiteboard, and draw it, in SVG where boxes don't do.",
	"Make it do something when pressing teaches something: step through a run, pull the plug, change the load. It is right " +
		"before anyone presses, too. Never hide the point behind a press: a part that says only “press a box” until then shows nothing, so one of them is chosen from the start. What is drawn is what one presses: no row of " +
		"numbers beside four cards. Buttons say what they show, never only a number.",
	"Follow one example through all parts, with the same names and colours. Say the plain word first and the code's own " +
		"word after it, once: “a list of what to do next (the queue)”.",
	"Colour has one job: what the part is about is the main colour, the rest is grey or outlined. Say below what each " +
		"colour means.",
	"Say what you don't know. A number is recorded, read, or called a guess. Check each sentence at its edges, such as the " +
		"highest role with the strictest setting: “never” and “always” are wrong more often than not.",
	"Columns end at about the same height, a checkbox stands before its words on one line, and no text runs over four lines.",
	"Avoid what gives it away: small capitals above titles, gradients, emoji, a coloured line beside every box, “under the " +
		"hood”, “magic”, “seamless”, and a last part that repeats the others. No questions to test the reader.",
];

/** How to explain, all of it. */
export const HOW_TO: string = [
	"# How an explainer works",
	...WORK,
	"# Making it good",
	...TASTE,
	`# Finished parts, to begin from with \`${TOOL("look")}({ part })\``,
	Object.keys(GOOD_PARTS).join(", "),
].join("\n\n");
