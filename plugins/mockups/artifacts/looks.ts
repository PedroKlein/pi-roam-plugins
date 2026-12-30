// How an artifact looks: with a design system of its place, with a look that comes with this plugin, or with neither.
import {
	arr,
	int,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	Server,
	type Static,
	str,
	type ThingId,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { artifactsPlugin } from "./plugin.ts";

export const Token = obj({
	name: str({ min: 1, max: 40, pattern: "^[a-z][a-z0-9-]*$" }),
	kind: oneOf("colour", "type", "font", "space", "corner", "shadow", "motion", "other"),
	label: str({ min: 1, max: 60 }),
	value: str({ min: 1, max: 1000 }),
	dark: opt(str({ min: 1, max: 1000 })),
	about: opt(str({ max: 300 })),
	choices: opt(
		arr(
			obj({
				label: str({ min: 1, max: 40 }),
				value: str({ min: 1, max: 1000 }),
				dark: opt(str({ min: 1, max: 1000 })),
			}),
			{ max: 12 },
		),
	),
});

/** A named value of a design system, `--name` in a piece's styles; `choices` are others worth trying. */
export type Token = Static<typeof Token>;

export const SystemPart = obj({
	name: str({ min: 1, max: 80 }),
	about: opt(str({ max: 1000 })),
	states: arr(obj({ label: str({ min: 1, max: 60 }), html: str({ min: 1, max: 20_000 }) }), { max: 12 }),
});

export const Rule = obj({ kind: oneOf("words", "always", "never"), text: str({ min: 1, max: 400 }) });

const Side = int({ min: 40, max: 4000 });

export const GoodScreen = obj({
	title: str({ min: 1, max: 120 }),
	width: Side,
	height: Side,
	html: str({ min: 1, max: 60_000 }),
});

export const System = obj({
	about: str({ max: 1000 }),
	scheme: oneOf("light", "dark"),
	tokens: arr(Token, { max: 200 }),
	css: str({ max: 200_000 }),
	parts: arr(SystemPart, { max: 80 }),
	rules: arr(Rule, { max: 60 }),
	screens: arr(GoodScreen, { max: 6 }),
});

/**
 * How everything of a product looks and speaks: `about` its feel and its people, `tokens` its values, `css` the classes
 * its `parts` are made of, and finished `screens` to copy.
 */
export type System = Static<typeof System>;

/** The looks that come with the plugin. */
export const Starter = oneOf("work", "phone", "site", "console");

export type Starter = Static<typeof Starter>;

export const Tuned = arr(obj({ name: str({ min: 1, max: 40 }), value: str({ min: 1, max: 1000 }) }), { max: 60 });

const FROM = [
	obj({ kind: lit("starter"), starter: Starter }),
	obj({ kind: lit("system"), system: str<ThingId>() }),
	obj({ kind: lit("none") }),
] as const;

export const StyleFrom = union(FROM);

/** Where an artifact's look comes from: a design system, a look that comes with the plugin, or its pieces themselves. */
export type StyleFrom = Static<typeof StyleFrom>;

export const Wanted = union([...FROM, obj({ kind: lit("nearest"), otherwise: Starter })]);

/** What to look like: also the session's nearest design system, or a starter where there is none. */
export type Wanted = Static<typeof Wanted>;

export const Style = obj({ from: StyleFrom, name: str(), look: union([System, nul()]), tuned: Tuned });

/**
 * An artifact's look, as a page draws with it: none for pieces that bring their own. `tuned` are tokens with another
 * value on this artifact only.
 */
export type Style = Static<typeof Style>;

/** An artifact's look. Its ticks are the ones the caller has on the thing. */
export const Look = artifactsPlugin.remote("look", {
	version: 1,
	params: { workspace: WorkspaceId, artifact: str<ThingId>() },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { style: Style },
	methods: {
		/** Changes where the look comes from, or tries other values for some of its tokens. */
		restyle: method(obj({ from: opt(Wanted), tuned: opt(Tuned) })),
	},
	ticks: {
		read: { gives: ["style"] },
		join: { gives: ["read"] },
		edit: { gives: ["join", "restyle"] },
	},
});
