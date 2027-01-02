// The looks a mockup starts from when the project has no design system of its own: finished parts and sizes for four
// kinds of product, so that a first drawing already looks like one. A subject changes the main colour and the fonts.
import type { Starter, System, Token } from "../share/looks.ts";
import { KIT_CSS } from "./kit-css.ts";
import { PARTS, PHONE_PARTS, SITE_PARTS } from "./starter-parts.ts";
import { CONSOLE_SCREENS, PHONE_SCREENS, SITE_SCREENS, WORK_SCREENS } from "./starter-screens.ts";

const MAINS = [
	{ label: "Ink", value: "#1c1e21", dark: "#f1f2f4" },
	{ label: "Ocean", value: "#1f62d0", dark: "#6ea2f7" },
	{ label: "Pine", value: "#0b6b50", dark: "#4fc29c" },
	{ label: "Plum", value: "#8a2f63", dark: "#e08bb9" },
	{ label: "Rust", value: "#b1441b", dark: "#f0946d" },
	{ label: "Teal", value: "#0c6b78", dark: "#58bfcd" },
];

const CORNERS = [
	{ label: "Square", value: "2px" },
	{ label: "Soft", value: "10px" },
	{ label: "Round", value: "18px" },
];

interface Sizes {
	readonly main: string;
	readonly text: number;
	readonly title: number;
	readonly display: number;
	readonly control: number;
	readonly corner: string;
	readonly font: string;
	readonly fontDisplay?: string;
	readonly canvas?: string;
}

const colour = (name: string, label: string, value: string, dark: string, about: string): Token => ({
	name,
	kind: "colour",
	label,
	value,
	dark,
	about,
});

const plain = (name: string, kind: Token["kind"], label: string, value: string, dark?: string): Token => ({
	name,
	kind,
	label,
	value,
	...(dark === undefined ? {} : { dark }),
});

const px = (size: number): string => `${String(size)}px`;

function tokensOf(sizes: Sizes): Token[] {
	const main = MAINS.find(({ label }) => label === sizes.main);

	return [
		{
			name: "main",
			kind: "colour",
			label: "Main",
			value: main?.value ?? sizes.main,
			dark: main?.dark ?? sizes.main,
			about: "The one thing to do next, and what is chosen",
			choices: MAINS,
		},
		colour("ink", "Ink", "#17191c", "#eeeff1", "Text and numbers"),
		colour("ink-2", "Ink, quiet", "#5b6068", "#a5aab3", "Second lines and labels"),
		colour("ink-3", "Ink, faint", "#676d77", "#8d939d", "Hints, times and icons"),
		colour("canvas", "Canvas", sizes.canvas ?? "#fbfbfc", "#101214", "Behind everything"),
		colour("surface", "Surface", "#ffffff", "#17191d", "Panels, fields and bars"),
		colour("raised", "Raised", "#ffffff", "#2a2e35", "Dialogs and menus"),
		colour("sunken", "Sunken", "#f6f7f8", "#131518", "The sidebar and table heads"),
		colour("sunken-2", "Sunken, more", "#edeef1", "#25282e", "Tags, tiles and tracks"),
		colour("line", "Line", "#e7e8eb", "#26292f", "Between things"),
		colour("line-2", "Line, clear", "#d6d9de", "#353940", "Around what can be pressed or typed in"),
		colour("line-3", "Line, strong", "#a9afb8", "#5a606a", "Empty checkboxes and switches"),
		colour("good", "Good", "#1b7f4b", "#4cc38a", "It worked, it runs, it went up"),
		colour("warn", "Careful", "#b26a00", "#e5a63b", "Needs a look soon"),
		colour("bad", "Bad", "#c4302b", "#ef6a63", "It failed, or can't be undone"),
		plain("on-main", "colour", "On main", "#ffffff", "#0f1113"),
		plain("main-strong", "colour", "Main, pressed", "color-mix(in oklab,var(--main) 86%,black)"),
		plain("main-text", "colour", "Main, as text", "var(--main)"),
		plain(
			"main-soft",
			"colour",
			"Main, behind",
			"color-mix(in oklab,var(--main) 11%,var(--surface))",
			"color-mix(in oklab,var(--main) 20%,var(--surface))",
		),
		...["good", "warn", "bad"].flatMap((name) => [
			plain(
				`${name}-text`,
				"colour",
				`${name}, as text`,
				`color-mix(in oklab,var(--${name}) 88%,black)`,
				`var(--${name})`,
			),
			plain(
				`${name}-soft`,
				"colour",
				`${name}, behind`,
				`color-mix(in oklab,var(--${name}) 12%,var(--surface))`,
				`color-mix(in oklab,var(--${name}) 18%,var(--surface))`,
			),
		]),
		plain("hover", "colour", "Under the pointer", "rgb(20 24 32/.045)", "rgb(255 255 255/.055)"),
		plain("hover-solid", "colour", "Button under the pointer", "#f6f7f8", "#1f2227"),
		plain("selected", "colour", "Chosen row", "rgb(20 24 32/.07)", "rgb(255 255 255/.09)"),
		plain("chart-1", "colour", "Chart 1", "var(--main)"),
		plain("chart-2", "colour", "Chart 2", "#8fa3bf", "#6f86a8"),
		plain("chart-3", "colour", "Chart 3", "#d59a3f", "#d8a24c"),
		plain("chart-4", "colour", "Chart 4", "#6d9f86", "#74ab90"),
		plain("font", "font", "Text", `${sizes.font}, system-ui, sans-serif`),
		plain("font-display", "font", "Headlines", `${sizes.fontDisplay ?? sizes.font}, system-ui, sans-serif`),
		plain("font-mono", "font", "Code", '"Geist Mono", ui-monospace, monospace'),
		plain("text-xs", "type", "Smallest", px(Math.max(12, sizes.text - 3))),
		plain("text-s", "type", "Small", px(sizes.text - 1)),
		plain("text", "type", "Body", px(sizes.text)),
		plain("text-l", "type", "Heading", px(sizes.text + 3)),
		plain("title", "type", "Title", px(sizes.title)),
		plain("display", "type", "Headline", px(sizes.display)),
		...[4, 8, 12, 16, 20, 24, 32, 40, 72].map((size, at) =>
			plain(`s${String([1, 2, 3, 4, 5, 6, 8, 9, 10][at])}`, "space", px(size), px(size)),
		),
		{ name: "corner", kind: "corner", label: "Corners", value: sizes.corner, choices: CORNERS },
		plain("corner-s", "corner", "Corners, small", "calc(var(--corner)*.7)"),
		plain("corner-l", "corner", "Corners, large", "calc(var(--corner)*1.4)"),
		plain("control", "other", "Height of buttons and fields", px(sizes.control)),
		plain("shadow-1", "shadow", "Panels", "0 1px 2px rgb(16 20 28/.05)", "none"),
		plain(
			"shadow-2",
			"shadow",
			"Menus",
			"0 8px 28px -6px rgb(16 20 28/.18),0 2px 6px rgb(16 20 28/.06)",
			"0 10px 30px rgb(0 0 0/.5)",
		),
		plain("shadow-3", "shadow", "Dialogs", "0 24px 64px -12px rgb(16 20 28/.32)", "0 24px 64px rgb(0 0 0/.6)"),
	];
}

const RULES: System["rules"] = [
	{ kind: "words", text: "Buttons name what happens: “Send invoice”, never “Submit”." },
	{ kind: "words", text: "An error says what went wrong and what to do next." },
	{ kind: "always", text: "One main button in a view. Everything else is a plain or quiet button." },
	{ kind: "always", text: "Numbers under each other are aligned right, with the same decimals." },
	{ kind: "never", text: "Colour alone to say something: a status has its word." },
	{ kind: "never", text: "A panel inside a panel. Use a line or space." },
	{ kind: "never", text: "Emoji as icons." },
];

/** The looks to start from, by name. */
export const STARTERS: Readonly<Record<"work" | "phone" | "site" | "console", System>> = {
	work: {
		about: "Quiet and exact. For people who work in it all day: tables, forms, settings and numbers.",
		scheme: "light",
		tokens: tokensOf({ main: "Ocean", text: 14, title: 24, display: 40, control: 36, corner: "10px", font: "Geist" }),
		css: KIT_CSS,
		parts: PARTS,
		rules: RULES,
		screens: WORK_SCREENS,
	},
	phone: {
		about: "Calm and close at hand. A phone app, used with one thumb and often in a hurry.",
		scheme: "light",
		tokens: tokensOf({
			main: "Pine",
			text: 16,
			title: 30,
			display: 40,
			control: 50,
			corner: "14px",
			font: "Inter",
			canvas: "#f4f5f6",
		}),
		css: `${KIT_CSS}.btn{font-weight:600}.btn.icon{border-radius:50%}`,
		parts: PHONE_PARTS,
		rules: [
			...RULES,
			{ kind: "always", text: "What is pressed is 44 px high or more, and the main button is near the thumb." },
		],
		screens: PHONE_SCREENS,
	},
	site: {
		about: "Open and sure of itself. Public pages people read once: a product, a shop, an article.",
		scheme: "light",
		tokens: tokensOf({
			main: "Ink",
			text: 17,
			title: 36,
			display: 72,
			control: 48,
			corner: "12px",
			font: "Figtree",
			fontDisplay: '"Bricolage Grotesque"',
			canvas: "#ffffff",
		}),
		css: `${KIT_CSS}.btn{padding:0 22px}`,
		parts: SITE_PARTS,
		rules: [
			...RULES,
			{
				kind: "always",
				text: "One idea in each section, and its proof: a number, a picture of the product, a name.",
			},
		],
		screens: SITE_SCREENS,
	},
	console: {
		about: "Dark and dense. Machines, logs, deployments and code, watched for hours by people who know them.",
		scheme: "dark",
		tokens: tokensOf({
			main: "Teal",
			text: 13,
			title: 21,
			display: 32,
			control: 32,
			corner: "7px",
			font: "Geist",
		}),
		css: `${KIT_CSS}.table{--table-row:38px}.nav{--nav-row:30px}.top{height:48px}.table th{height:34px}`,
		parts: PARTS,
		rules: RULES,
		screens: CONSOLE_SCREENS,
	},
};

export const isStarter = (name: string): name is Starter => Object.hasOwn(STARTERS, name);

/** A design system that says nothing yet. */
export const EMPTY: System = { about: "", scheme: "light", tokens: [], css: "", parts: [], rules: [], screens: [] };
