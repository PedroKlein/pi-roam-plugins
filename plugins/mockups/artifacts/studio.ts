// What a kind's agent tools use to draw with a look: read it, draw with it, and see the result.
import {
	agentTool,
	arr,
	bool,
	type Context,
	type Ctx,
	described,
	forbidden,
	invalid,
	type KindName,
	lit,
	obj,
	opt,
	type PiRoamPrincipal,
	str,
	type ThingId,
	type WithTicks,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import { Look, type Starter, type Style, Tuned, type Wanted } from "./looks.ts";
import { artifactsPlugin } from "./plugin.ts";

/** How a part looks; colours as `#rrggbb`, sizes in pixels. */
export interface PartLook {
	readonly colour: string;
	readonly background: string;
	readonly size: number;
	readonly weight: number;
	readonly corners: number;
	readonly border: string;
}

export interface ReadPart {
	readonly name: string;
	readonly role: string;
	/** Its own text, without that of the parts in it. */
	readonly text: string;
	/** All the text in it. */
	readonly full: string;
	readonly box: readonly [number, number, number, number];
	readonly look: PartLook;
}

/** A page as the agent's browser reads it. */
export interface ReadPage {
	readonly parts: readonly ReadPart[];
	/** What is wrong with it to the eye. */
	readonly flaws: readonly string[];
	/** Colours of the page's `--name` variables, by name. */
	readonly colours: Readonly<Record<string, string>>;
}

export interface Size {
	readonly width: number;
	readonly height: number;
}

export interface Seen {
	/** A PNG, as Base64. */
	readonly picture: string;
	readonly page: ReadPage;
}

/** What to look at: a page written here, one at an address, or the one another agent's browser is at. */
export type Sight =
	| { readonly kind: "document"; readonly html: string }
	| { readonly kind: "url"; readonly url: string }
	| { readonly kind: "browser"; readonly name: string };

/** A browser of the agent's own, on the machine its session works on. */
export interface Eyes {
	/** Looks at `sight` at `size`: its picture, its parts, and the colours of its variables `names`. */
	readonly look: (sight: Sight, size: Size, names?: readonly string[]) => Promise<Seen>;
}

/** What an agent asked of a look: nothing for all of it, in short. */
export interface AskedOfLook {
	readonly parts?: readonly string[] | undefined;
	readonly screen?: string | undefined;
	readonly css?: boolean | undefined;
}

export interface Studio {
	/** A look in words, or what was asked of it. */
	readonly brief: (style: Style, asked: AskedOfLook) => string;
	/** A piece as a page of its own, and what is wrong with it as far as its text tells. */
	readonly draw: (
		html: string,
		style: Style,
		isOther?: boolean,
	) => { readonly html: string; readonly faults: readonly string[] };
	/** `name` tells the browsers of different conversations apart. */
	readonly eyes: (env: ExecutionEnv | undefined, name: string, context: Context) => Eyes;
}

export const Studios = artifactsPlugin.registry<Studio, Studio | undefined>("studio", { version: 1 });

/** What to draw with, once this plugin runs beside the kind's. */
export function studioFrom(studio: Studio | undefined): Studio {
	if (studio === undefined) {
		throw invalid("args", "The Artifacts plugin isn't running here, so nothing can be drawn.");
	}

	return studio;
}

/** What an artifact is drawn with, for whoever may see it. */
export async function styleOf(
	at: { readonly workspace: WorkspaceId; readonly artifact: ThingId },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Style> {
	const look = withTicks(await ctx.get(Look, at), "read");

	if (look === undefined) {
		throw forbidden("You may not see this.");
	}

	return look.style.value;
}

/** An artifact's look, for agents who may change it. */
export async function lookOf(
	at: { readonly workspace: WorkspaceId; readonly artifact: ThingId },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WithTicks<typeof Look, ["edit"]>> {
	const look = withTicks(await ctx.get(Look, at), "edit");

	if (look === undefined) {
		throw forbidden("You may only look at this.");
	}

	return look;
}

/** The kind of a design system. */
export const SYSTEM = artifactsPlugin.id("system") as KindName;

/** The tool that makes one. */
export const MAKE_SYSTEM = agentTool(SYSTEM, "make");

/** What an agent may ask of a look, for a kind's tools. */
export const LOOK_ARGS = {
	parts: opt(
		described(arr(str({ min: 1, max: 80 }), { max: 20 }), "The HTML of these parts, in each of their states."),
	),
	screen: opt(described(str({ min: 1, max: 120 }), "The whole HTML of this good screen, to begin from.")),
	css: opt(described(bool(), "All its classes.")),
};

const Named = str({ min: 1, max: 80 });

/** How an agent names a look, for a kind's tools. */
export const STYLE_ARGS = {
	style: opt(
		described(
			Named,
			"Its look: `work` (apps with tables, forms and numbers), `phone` (a phone app), `site` (public pages, shops), " +
				"`console` (dark, for machines, logs and code), or a design system's id. `none` only to copy a product that " +
				"has its own styles.",
		),
	),
	values: opt(
		described(
			Tuned,
			'Its own values for tokens: `[{ name: "main", value: "#7a1f3d" }]`. Its subject wants its own main colour.',
		),
	),
};

/** The look an agent named; without a name, the session's design system or else `otherwise`. */
export function wantedLook(style: string | undefined, otherwise: Starter): Wanted {
	if (style === undefined) {
		return { kind: "nearest", otherwise };
	}

	const starter = STARTERS.find((each) => each === style);

	if (starter !== undefined) {
		return { kind: "starter", starter };
	}

	return style === "none" ? { kind: "none" } : { kind: "system", system: style as ThingId };
}

const STARTERS: readonly Starter[] = ["work", "phone", "site", "console"];

export const Image = obj({ type: lit("image"), data: str(), mimeType: str() });

/** What a tool answers that shows the agent a picture. */
export const imageOf = ({ picture }: Seen) => ({ type: "image", data: picture, mimeType: "image/png" }) as const;

export const Wrong = described(arr(str()), "What is wrong to the eye. Fix all of it.");
