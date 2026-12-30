// What the agent reads before it draws: how a mockup works, how to make screens worth looking at, and how to draw a
// plugin for Pi Roam. It is asked for with the tools, so it costs nothing in a session that draws nothing.
import { agentTool } from "@earendil-works/pi-roam/v1";
import { MockupKind, SystemKind } from "../contract.ts";
import { STARTERS } from "./starters.ts";

const TOOL = (verb: string): string => agentTool(MockupKind.name, verb);

/** The prompt keeps only its first 120 characters. */
export const MOCKUP_DESCRIPTION =
	"Mockups: draw screens before you build them; people comment, pick and press through. Read this namespace's api first.";

/** `api()` shows these only up to 400 characters. How to draw comes with `look` and `parts` instead. */
export const MOCKUP_INSTRUCTIONS = [
	"For a new subject: 1. `make`. 2. `look({})` and print all of it: how to draw well, and with what. For a Pi Roam",
	"plugin `parts({})` instead. 3. `look({ screen })`: a finished screen near to yours. 4. `screen` for each: print the",
	"answer, fix what is `wrong`. 5. `see` each, make the weakest thing better. 6. Every round ends with `show`.",
].join(" ");

const WORK = [
	`Make one mockup for a subject with ${TOOL("make")}, draw its screens one by one with ${TOOL("screen")}. It opens ` +
		"over the whole page with the first screen, so don't open it yourself. After that go on with the same mockup: " +
		`change its screens, add new ones, answer what people say on it, and end each round with ${TOOL("show")}.`,
	`A mockup has a look, which gives its plain screens finished parts, fonts and values. Read what ${TOOL("look")} ` +
		`says of it, then read the good screen nearest to yours whole (\`look({ screen })\`) and build yours the same ` +
		"way: its shell, its spacing, its density. Use the look's classes and variables; write CSS of your own only for " +
		"what it has no part for, with its variables. Don't repeat the look's CSS in a screen: it is already there.",
	'Icons are `<i data-icon="calendar"></i>`, any name from Lucide. Charts are drawn from numbers: `<div class="chart" ' +
		'data-chart="line" data-series="4,8,6;3,5,4" data-labels="Mon,Tue,Wed">`. Never draw either by hand.',
	`${TOOL("screen")} answers what is wrong with what you drew: cut off, too narrow, hard to read, parts that don't ` +
		"exist. Print that answer, and fix all of it before you go on.",
	`Then see every screen yourself with ${TOOL("see")} (\`image(result.image)\`) before you say anything about it, beside the good ` +
		"screens you began from. Fix the weakest thing you see, and look again. Two rounds " +
		"are normal. If this machine has no browser, say so once and check the HTML with more care.",
	"A page holds sections, a section is a row of screens under a heading. When there is a real choice, draw two or " +
		"three options in one section with `option` A, B, C: ways that differ in how they work, not in colour. Say in the " +
		"chat which you would take and why. Put the screens that follow in a section of their own.",
	"A screen is one whole state of the interface at its true size. Draw the states that matter too: empty, loading, " +
		"failed, very long. What is longer than its window has the window's `height` and `<body data-scroll>`; to show a " +
		"public page whole, give it its full height instead.",
	'Give every part a person may talk about a `data-name` in plain words: `data-name="Book button"`. Comments hold on ' +
		"to it, so keep the names when you change a screen.",
	'People press through with Play: put `data-to="pay"` on what leads to another screen. What they type or choose in a ' +
		'field with a `name` stays filled in on the next screens, and shows in any element with `data-value="that name"`.',
	`Comments come to you when people send them, with a message. Do them, then answer each with ${TOOL("reply")}. Leave ` +
		`alone what ${TOOL("read")} calls "not sent to you yet": people still talk about it. Leave a ` +
		`${TOOL("note")} for what a screen can't say itself, and ${TOOL("ask")} about what you can't know. Pick the change ` +
		"over the discussion: draw it, they see it at once. Never change what nobody spoke of.",
	`Once you have built a screen for real, compare it with ${TOOL("check")} and fix what differs. Build with the look's ` +
		"own values, never with ones you read off a picture.",
	`Has the project its own look in code (CSS variables, a theme, a component library) but no design system here? Offer ` +
		`to make one from it with ${agentTool(SystemKind.name, "make")}, and draw with the project's values either way.`,
];

const TASTE = [
	"Your screens should pass for screenshots of a good product that has been out for years. What gives a toy away: " +
		"few big boxes with little in them, everything centred, one accent colour on everything, made-up shapes instead of " +
		"parts, round numbers, no navigation, no second level of detail.",
	"Start from the subject. Who uses it, where, and what one thing should this screen let them do? Then ask what else " +
		"is on that screen in a real product: where am I, what else can I do, who am I, what changed, what is the state of " +
		"each thing. Draw the whole window with its navigation, not a card floating in it.",
	"What shows twice agrees: the pane beside a list has the numbers of the row it is about, and totals add up.",
	"Fill it as real use would. Six to ten rows, not three. Names, amounts, dates and places of this product, uneven as " +
		"in life: a long name, a late one, an empty field. Never lorem ipsum, never “Item 1”.",
	"Pick the density from the work: tools used all day are tight, with 13 to 14 px text and 36 px controls; a phone and " +
		"a public page have room. On a tablet people press with fingers from further away: set `--text:16px` and " +
		"`--control:48px`, and use the width for a list with its details beside it, not for a stretched phone. What hangs on a wall is " +
		"read from two metres or more: nothing below 18 px, and what matters most at 28 px or more.",
	"Draw for the screen the thing is used on. Something people do at a desk or a counter, or watch on a wall, is not a " +
		"phone screen: draw a phone only when they asked for one or it is used on the go.",
	"Let one thing lead on each screen: one main button, one largest text, one place of strong colour. The rest is " +
		"quiet, and greys do most of the work. Set the look's `main` to a colour that fits the subject. Align everything to " +
		"few edges, and let related things stand closer than unrelated ones.",
	"Avoid the looks that come by themselves: purple gradients, cream paper with a serif and terracotta, black with one " +
		"neon colour, a card around everything, an icon on every heading, small capitals above titles, a row of three equal " +
		"feature boxes, shadows on shadows.",
	"Type does most of the work. Few sizes with clear steps between them, lines under 70 characters, numbers in columns " +
		"aligned. Text has a contrast of 4.5 to 1 or more, and what is pressed on a phone is 44 px high.",
	'Write the words with care, they are the design too. Buttons name what happens ("Book Alder Hut", not "Submit"). ' +
		"An error says what went wrong and what to do. No filler.",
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
		"`--semantic-color-background-canvas`, `--semantic-color-border-edge`, `--semantic-dimension-space-gap-small`, " +
		"`-medium`, `-large`, `--semantic-font-family-ui`.",
	"Pi Roam is quiet: rows with a line between them rather than cards, plain sentences, sentence case, little colour. " +
		"A notice only for what needs people now. Lists hold up with fifty rows and long names.",
	"Know where it will live, and draw it there. What you write shows as a tab beside the chat, about 360 px wide: no " +
		"tables or rows of numbers side by side there, but rows with two short lines and a status. It is a tab unless an outermost " +
		'element says another place: `<div data-spot="chat">` for a card in the conversation, `"message-box"` for a line ' +
		'or chips below the message box, `"sidebar"` for a group of rows in the sidebar, `"dialog"` for a dialog over the ' +
		"page. One screen may fill several; without any other part there is no tab. Pi Roam's `ui-extension-points.md` " +
		"lists every place a plugin can add to.",
];

/** How to draw, for screens of a look's parts or for a plugin of Pi Roam's own. */
export const howToDraw = (look: "plain" | "roam"): string =>
	[
		"# How a mockup works",
		...WORK,
		"# Drawing well",
		...TASTE,
		...(look === "roam" ? ["# Drawing for Pi Roam", ...ROAM] : []),
	].join("\n\n");

export const SYSTEM_DESCRIPTION =
	"Design systems: how this product looks and speaks. Mockups draw with it, and so should what you build.";

const SYSTEM = (verb: string): string => agentTool(SystemKind.name, verb);

/** `api()` shows these only up to 400 characters. */
export const SYSTEM_INSTRUCTIONS =
	"Follow the session's design system in mockups and in the code you write: `read` gives it in short, then ask for the " +
	"parts you need. Before you `make` or `write` one, `read({ how: true })` says how.";

/** How to make and keep a design system. */
export const HOW_TO_MAKE = [
	`A design system says how one product looks and speaks. ${SYSTEM("read")} gives the session's in short; ask for the ` +
		"parts you need by name, never for everything. Follow it in mockups and in the code you write.",
	"To make one from a project that exists, read before you write: its CSS variables or theme file, its component " +
		"library, a `DESIGN.md` if there is one, and two or three finished pages. Take the values as they are, with the " +
		"names the code uses, so that a mockup's `var(--…)` is the one in the build. Write down what the code does, not what " +
		"you would like; ask about contradictions.",
	`For a new product, start \`from\` the look nearest to it (${Object.keys(STARTERS).join(", ")}) and change what makes ` +
		"it this product's: the main colour, the fonts, the corners, the words, the good screens.",
	"What it holds: `about`, how it feels and who uses it. `tokens`, each value with its job in `about`, its `dark` " +
		"version, and `choices` where people may want to try others. `css`, the classes. `parts`, each with its states as " +
		"HTML made of those classes, and when not to use it; also what shows when there is nothing, while it loads and when " +
		"it fails. `rules` for words, always and never. Two or three good `screens`, finished ones: they teach more than any " +
		"rule. Leave out what nobody decided.",
	`Then make or restyle a mockup with it: its Design system tab shows it all, and people try its choices there. Those ` +
		"stay on that mockup.",
	"A project's design system is there for all its sessions, and people decide on it. You mostly can't write it yourself: " +
		`make one in your session with the same name (\`from\` its id), change that, draw the mockup with it, and tell the ` +
		"person that the button at the top of its Design system tab puts it in the whole project.",
	'For Pi Roam plugins you need none: screens with `look: "roam"` are drawn with Pi Roam\'s own parts and values.',
].join("\n\n");
