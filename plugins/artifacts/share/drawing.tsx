// How a kind draws its pieces: HTML of its own in a sandboxed frame, with the look its artifact has.
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Held, plugin, useHeld } from "@earendil-works/pi-roam/v1/web";
import type { Ref } from "react";
import type { Part } from "./contract.ts";
import type { Dress } from "./dress.ts";
import { Look, type Style } from "./looks.ts";
import { artifactsPlugin } from "./plugin.ts";
import { type Box, drawn, type FoundPart } from "./web.tsx";

const base = plugin(artifactsPlugin.name);

/** What people typed or chose in what they pressed through, by its field's name. */
export type Values = Readonly<Record<string, string>>;

/** A drawing that brings all its styles; `[data-piece="own"]` marks what of it is the piece. */
export interface Drawing extends Dress {
	readonly html: string;
}

/** What one may ask a frame. */
export interface FrameHandle {
	/** The part at a point of the piece, in its own pixels. */
	readonly at: (x: number, y: number) => Promise<FoundPart | null>;
	/** The drawn piece as it looks now: a page of its own, without scripts. */
	readonly still: () => Promise<string>;
	/** Prints it, and settles once that is over; for a frame with `canPrint`. */
	readonly print: () => Promise<void>;
}

export interface FrameProps {
	readonly title: string;
	/** Another one is another drawing: it loads behind the one shown. */
	readonly version: string;
	/** HTML to draw with `style`, or a whole drawing; none when it can't be had. */
	readonly load: () => Promise<string | Drawing | undefined>;
	readonly style: Style;
	/** Whether it shows dark where the look is light, or the other way round. */
	readonly isOther?: boolean;
	/** What its fields hold at first, by their names. */
	readonly values?: Values;
	/** Whether people press things in it. */
	readonly isPressed?: boolean;
	/** Whether it may open the browser's print window. */
	readonly canPrint?: boolean;
	/** Parts whose places `onBoxes` tells, whenever the piece is drawn or they change. */
	readonly parts?: readonly Part[];
	readonly onBoxes?: (boxes: readonly (Box | null)[]) => void;
	/** It is drawn: how high it is, and what is wrong with it. */
	readonly onDrawn?: (drawn: { readonly height: number; readonly faults: readonly string[] }) => void;
	/** Its content is as high as this now, for a kind whose frame grows with it. */
	readonly onHeight?: (height: number) => void;
	/** The part people point at, where they press things in it; none beside every part. */
	readonly onPoint?: (found: FoundPart | null) => void;
	/** A press on something with `data-to`. */
	readonly onGo?: (to: string, values: Values) => void;
	/** A key pressed in it that it did nothing with. */
	readonly onKey?: (key: string) => void;
	readonly ref?: Ref<FrameHandle>;
}

export interface LookPageProps {
	/** Where the artifact is open. */
	readonly workspace: WorkspaceId;
	readonly artifact: ThingId;
	readonly isOther?: boolean;
}

export interface OtherSchemeProps {
	readonly style: Style;
	readonly isOther: boolean;
	readonly onChange: (isOther: boolean) => void;
}

/** The parts' names, for the plugin that draws them. */
export const DRAWING = {
	frame: base.component<FrameProps>("frame"),
	lookPage: base.component<LookPageProps>("look-page"),
	otherScheme: base.component<OtherSchemeProps>("other-scheme"),
} as const;

/** A piece as large as what it stands in. A new version takes the place of the one before once it is drawn. */
export const Frame = drawn(DRAWING.frame);
/** An artifact's look, as a page of it: people try its choices there, and keep it for their project. */
export const LookPage = drawn(DRAWING.lookPage);
/** Shows the look's other version, dark or light; nothing where it has only one. */
export const OtherScheme = drawn(DRAWING.otherScheme);

const STYLE = ["style"] as const;

export type HeldLook = Held<typeof Look, typeof STYLE>;

/** An artifact's look; none until it is there. */
export function useLook(workspace: WorkspaceId, artifact: ThingId): HeldLook | undefined {
	const look = useHeld(Look, { workspace, artifact }, STYLE);

	return look.kind === "ready" ? look.held : undefined;
}
