// What the agent reads before it draws: how a mockup works, how to make screens worth looking at, and how to draw a
// plugin for Pi Roam. It is asked for with the tools, so it costs nothing in a session that draws nothing.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { MockupKind } from "../contract.ts";

const TOOL = (verb: string): string => agentTool(MockupKind.name, verb);

/** The prompt keeps only its first 120 characters. */
export const MOCKUP_DESCRIPTION =
	"Mockups: screens you draw before building, on a canvas people comment on, pick from and press through. Read the " +
	"instructions before you draw.";

const WORK = [
	`Make one mockup for a subject with ${TOOL("make")}, draw its screens one by one with ${TOOL("screen")}. It opens ` +
		"over the whole page with the first screen, so don't open it yourself. After that go on with the same mockup: " +
		`change its screens, add new ones, answer what people say on it, and end each later round with ${TOOL("show")}.`,
	"A page holds sections, a section is a row of screens under a heading. When there is a real choice, draw two or " +
		"three options in one section with `option` A, B, C: ways that differ in how they work, not in colour. Say in the " +
		"chat which you would take and why. Put the screens that follow in a section of their own.",
	"A screen is one whole state of the interface at its true size, with content that could be real: names, numbers and " +
		"dates of this product, never lorem ipsum. Draw the states that matter too: empty, loading, failed, very long.",
	"Each screen stands alone in a sandboxed frame: put its styles in a `style` element and its pictures in as SVG or " +
		"`data:`; https resources load too. Its content must fit its width and height. Share one look between screens by " +
		"repeating the same CSS variables on top of each. Scripts run, but keep them for what must move.",
	'Give every part a person may talk about a `data-name` in plain words: `data-name="Book button"`. Comments hold on ' +
		'to it, so keep the names when you change a screen. Put `data-to="pay"` on what leads to another screen, so that ' +
		"people can press through with Play.",
	`When people commented, their words are in your prompt. Do them, then answer each with ${TOOL("reply")}. Leave a ` +
		`${TOOL("note")} for what a screen can't say itself, and ${TOOL("ask")} about what you can't know. Pick the change ` +
		"over the discussion: draw it, they see it at once. Never change what nobody spoke of.",
	`To see a plain screen yourself, write its ${TOOL("source")} to a file and open it in a browser at its size.`,
];

const TASTE = [
	"How to make it good, when the project has no design system or existing look. If it has one, that always wins: read " +
		"its tokens and components first and use those values.",
	"Start from the subject. Who uses it, where, and what one thing should this screen let them do? Before any HTML, " +
		"settle on four to six colours with a job each, one or two typefaces, a spacing step and a corner. Write them as " +
		"variables and use nothing else.",
	"Let one thing lead on each screen: one main button, one largest text, one place of strong colour. The rest is " +
		"quiet. Order by what people need first. Take away before you add: a line, a box or an icon has to earn its place.",
	"Avoid the looks that come by themselves: purple gradients, cream paper with a serif and terracotta, black with one " +
		"neon colour, a card around everything, an emoji or icon on every heading, small capitals above titles, a row of " +
		"three equal feature boxes, pills everywhere, shadows on shadows.",
	"Type does most of the work. Few sizes with clear steps between them, body text of 15 to 17 px on a phone, lines " +
		"under 70 characters, numbers in columns aligned. Text has a contrast of 4.5 to 1 or more, and what is pressed on " +
		"a phone is 44 px high.",
	'Write the words with care, they are the design too. Buttons name what happens ("Book Alder Hut", not "Submit"). ' +
		"An error says what went wrong and what to do. No filler.",
	"Then look at it once more as someone who has never seen it, and fix the weakest part before you show it.",
];

const ROAM = [
	"For a Pi Roam plugin use `look: \"roam\"`. The screen is then only your plugin's own part: Pi Roam's page is drawn " +
		"around it, and people switch between Session, Session dark, Start page and Phone. Its styles, font and colours " +
		"are the running Pi Roam's own. Leave out `width` and `height`: they come from the page.",
	`Build it from Pi Roam's parts, written as tags: \`<ui-button hierarchy="primary">Add</ui-button>\`, ` +
		'`<ui-field.root><ui-field.label>Name</ui-field.label><ui-input placeholder="Name or repo"></ui-input>' +
		`</ui-field.root>\`. ${TOOL("parts")} lists them; look up those you use, never guess a name or an attribute. ` +
		'Close every tag: HTML has no `<ui-input />`. An icon is `<ui-icon name="Add"></ui-icon>`, and `icon-start="Add"` ' +
		"puts one in a button.",
	"One `primary` button in a view, `secondary` for others, `tertiary` for quiet ones and icon buttons. A part's own " +
		"look is right as it is: don't restyle it. For your own layout use plain elements with Pi Roam's variables, never a " +
		"colour or size of your own: `--semantic-color-text-primary`, `--semantic-color-text-secondary`, " +
		"`--semantic-color-background-primary`, `--semantic-color-border-edge`, `--semantic-dimension-space-gap-small`, " +
		"`-medium`, `-large`, `--semantic-font-family-ui`.",
	"Pi Roam is quiet: rows with a line between them rather than cards, plain sentences, sentence case, little colour. " +
		"A notice only for what needs people now. Lists hold up with fifty rows and long names.",
	"Know where it will live, and draw it there. A plugin can add: a tab beside the chat (a thing's view), a line or " +
		"button at the message box, a card in the conversation, a row in the sidebar, a part of a place's page, a dialog, " +
		"settings rows, and a card in the Inbox. Pi Roam's `ui-extension-points.md` lists them all.",
];

/** How to use the tools, asked for with them. */
export const MOCKUP_INSTRUCTIONS = [
	"# How a mockup works",
	...WORK,
	"# Drawing well",
	...TASTE,
	"# Drawing for Pi Roam",
	...ROAM,
].join("\n\n");
