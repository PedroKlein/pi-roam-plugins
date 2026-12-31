// The parts a kind of artifact builds its page from. Each is drawn by the Artifacts plugin; a kind puts them where it
// wants, gives them its own words, and leaves out or replaces those that don't fit it.
import type { PersonId, SessionId, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Held, plugin, useComponent } from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";
import type { Author, Here, Line, Moving, Part, Spot, Talk } from "./contract.ts";
import { artifactsPlugin } from "./plugin.ts";

const base = plugin(artifactsPlugin.name);

/** A box in a piece's own pixels. */
export interface Box {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

/** A part with where it is now. */
export interface FoundPart {
	readonly part: Part;
	readonly box: Box;
}

/** A comment being written: only its writer sees it. */
export interface Draft extends FoundPart {
	readonly on: string;
	/** The size of the piece it is on. */
	readonly size: { readonly w: number; readonly h: number };
}

/** Someone a comment can ask. */
export interface Who {
	readonly person: PersonId;
	readonly name: string;
}

/** What a face or a name is drawn from. */
export interface People {
	readonly me: string;
	/** Whether someone else has the artifact open. */
	readonly isShared: boolean;
	/** Those who have it open, each once, oneself first. */
	readonly here: readonly Here[];
	/** The others who may answer here, whether they have it open or not. */
	readonly others: readonly Who[];
	/** Everyone's, for what they wrote. */
	readonly names: readonly string[];
	readonly colorOf: (author: Author) => string;
	/** "You" for oneself. */
	readonly nameOf: (author: Author) => string;
}

export interface Send {
	/** Whether the comments are on their way. */
	readonly send: (comments: readonly string[], words?: string) => Promise<boolean>;
	readonly isPending: boolean;
	readonly error: string | undefined;
}

export const TALK_READ = ["comments", "here", "me"] as const;

/** The comment whose thread shows; with `from`, who opened it was somewhere else, so it is brought into view. */
export interface Opened {
	readonly comment: string;
	readonly from?: symbol;
}

/** An artifact as it is open in one tab: what is said about it, and by whom. Every part below stands in one. */
export interface Room {
	readonly workspace: WorkspaceId;
	readonly artifact: ThingId;
	readonly comments: readonly Line[];
	readonly people: People;
	readonly talk: Held<typeof Talk, typeof TALK_READ>;
	/** Where the artifact is, by name. */
	readonly place: string;
	/** Only where the artifact is a session's. */
	readonly session?: SessionId;
	/** Only for people who may write to the session's agent. */
	readonly pi?: Send | undefined;
	readonly open: Opened | undefined;
	readonly setOpen: (open: Opened | undefined) => void;
	/** Tells the others what one does here. */
	readonly move: (moving: Moving) => void;
}

/** How a kind speaks of its pieces, where the parts' own words are too general. */
export interface KindWords {
	/** A piece in a few words, by its id: "B", "slide 3". */
	readonly piece: (on: string) => string;
	readonly whole?: string;
	readonly noComments?: string;
	readonly nothingOpen?: string;
	readonly partGone?: string;
	readonly back?: string;
}

export interface RoomProps {
	readonly workspace: WorkspaceId;
	readonly artifact: ThingId;
	/** The name of the thing's kind. */
	readonly kind: string;
	readonly words: KindWords;
	/** What people did here besides commenting: colours go by who came first. */
	readonly acts?: readonly { readonly by: Author; readonly at?: number }[];
	/** Brings a piece into view, for a comment opened from somewhere else. */
	readonly onShow?: (on: string) => void;
	readonly children: (room: Room) => ReactNode;
}

/** Something beside the artifact, next to the chat and the comments. */
export interface Aside {
	readonly id: string;
	readonly title: string;
	readonly content: ReactNode;
}

export interface Tab {
	readonly id: string;
	readonly title: string;
	/** Set off from those before it, as something of another sort. */
	readonly isApart?: boolean;
}

export interface TabsProps {
	readonly label: string;
	/** Nothing shows while there is only one. */
	readonly tabs: readonly Tab[];
	readonly shown: string | undefined;
	readonly onChoose: (id: string) => void;
}

export interface FollowingProps {
	readonly who: Author;
	/** Says what one sees. */
	readonly text: string;
	readonly children: ReactNode;
}

interface LayoutProps {
	readonly name: string;
	/** What leads to the artifact's pages, such as `Tabs`. */
	readonly nav?: ReactNode;
	readonly actions?: ReactNode;
	readonly children: ReactNode;
}

export interface LargeProps extends LayoutProps {
	readonly close: () => void;
	readonly asides?: readonly Aside[];
	/** Without it, nobody can be followed. */
	readonly onFollow?: (key: string) => void;
	/** The person drags the line beside the chat; answers what to call after. */
	readonly onResize?: () => () => void;
}

export interface SmallProps extends LayoutProps {
	readonly onLarge: () => void;
}

export interface RingProps {
	readonly box: Box;
	readonly isHint?: boolean;
}

export interface PinProps {
	readonly line: Line;
	/** Where its part is, in the pixels of what the pin stands in. */
	readonly box: Box;
}

export interface CommentProps {
	readonly line: Line;
	readonly isGone?: boolean;
}

export interface NewCommentProps {
	readonly draft: Draft;
	readonly onClose: () => void;
	/** Another way to add it, which sends it to Pi at once: `otherwise` is what it says when nothing was written. */
	readonly now?: { readonly action: string; readonly hint: string; readonly otherwise: string };
}

export interface CardProps {
	readonly name: string;
	readonly about: string;
	readonly icon: ReactNode;
	readonly onOpen: () => void;
	readonly actions?: ReactNode;
	/** The artifact in small. */
	readonly children?: ReactNode;
}

export interface OpenOnceProps {
	/** Whether there is something to see yet. */
	readonly isReady: boolean;
	readonly open: () => void;
}

const TOKENS = {
	window: base.component<{ readonly close: () => void; readonly children: ReactNode }>("window"),
	room: base.component<RoomProps>("room"),
	large: base.component<LargeProps>("large"),
	small: base.component<SmallProps>("small"),
	tabs: base.component<TabsProps>("tabs"),
	tools: base.component<{ readonly children: ReactNode }>("tools"),
	following: base.component<FollowingProps>("following"),
	pin: base.component<PinProps>("pin"),
	ring: base.component<RingProps>("ring"),
	comment: base.component<CommentProps>("comment"),
	newComment: base.component<NewCommentProps>("new-comment"),
	face: base.component<{ readonly who: Author; readonly people: People }>("face"),
	cursors: base.component<{ readonly page: string }>("cursors"),
	card: base.component<CardProps>("card"),
	openOnce: base.component<OpenOnceProps>("open-once"),
} as const;

/** The parts' names, for the plugin that draws them. */
export const PARTS = TOKENS;

/** A part drawn by whoever has the token's component. */
export function drawn<P extends object>(token: Parameters<typeof useComponent<P>>[0]): (props: P) => ReactNode {
	return function Drawn(props: P): ReactNode {
		const Part = useComponent<P>(token);

		return Part === undefined ? null : <Part {...props} />;
	};
}

/** The whole page's window, for an artifact's large view. */
export const Window = drawn(TOKENS.window);
export const ArtifactRoom = drawn(TOKENS.room);
/** The large view: the artifact, with the session's chat and the comments beside it. */
export const Large = drawn(TOKENS.large);
/** The artifact in a tab. */
export const Small = drawn(TOKENS.small);
/** The artifact's pages by name. */
export const Tabs = drawn(TOKENS.tabs);
/** A row of buttons over the artifact's foot. */
export const Tools = drawn(TOKENS.tools);
/** Marks that one sees what someone else does; its buttons are the way out. */
export const Following = drawn(TOKENS.following);
export const Pin = drawn(TOKENS.pin);
export const Ring = drawn(TOKENS.ring);
/** A comment's thread, as wide as what it stands in. */
export const Comment = drawn(TOKENS.comment);
export const NewComment = drawn(TOKENS.newComment);
export const Face = drawn(TOKENS.face);
/** The others' cursors on a page, in what they point at. */
export const Cursors = drawn(TOKENS.cursors);
/** An artifact in the conversation. */
export const Card = drawn(TOKENS.card);
/** Opens an artifact that was made while the person had the session open, once, and never over what they write. */
export const OpenOnce = drawn(TOKENS.openOnce);

/** A question about a comment, away from the artifact's page. */
export interface About {
	readonly name: string;
	/** The piece it is on, in a few words. */
	readonly piece: string;
	/** All of a piece, in the kind's words. */
	readonly whole?: string;
	/** The part it is about. */
	readonly picture?: ReactNode;
}

/** What the parts that stand outside an artifact's page need of a kind: the message box and the Inbox. */
export interface ArtifactKind {
	/** Its name. */
	readonly kind: string;
	readonly open: (workspace: WorkspaceId, artifact: ThingId) => void;
	readonly About: ComponentType<{
		readonly workspace: WorkspaceId;
		readonly artifact: ThingId;
		readonly line: Line;
		readonly children: (about: About) => ReactNode;
	}>;
}

export const ArtifactKinds = base.registry<ArtifactKind, readonly ArtifactKind[]>("kinds", { version: 1 });

/** Where a comment's part is now; none once it is gone. */
export function boxOf(
	{ part, spot }: { readonly part: Part; readonly spot: Spot },
	{ w, h }: { readonly w: number; readonly h: number },
	found: Box | null | undefined,
): Box {
	return part.path === "" ? { x: 0, y: 0, w, h } : (found ?? { x: spot.x * w, y: spot.y * h, w: 0, h: 0 });
}
