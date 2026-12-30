// What is said about an artifact as Pi reads it, for a kind's tools and prompt and for the messages that bring comments.
import {
	agentTool,
	type Ctx,
	isChordError,
	type PiRoamPrincipal,
	type ThingId,
	type WithTicks,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type Line, type Part, type Said, Talk, type Thread } from "./contract.ts";
import { artifactsPlugin } from "./plugin.ts";

/** An artifact in words. */
export interface Described {
	readonly name: string;
	/** A piece in a few words, by its id. */
	readonly piece: (on: string) => string;
}

/** What a message that brings comments needs of a kind. The kind's own tools have a `read` that takes a `comment`. */
export interface KindInWords {
	/** Its name. */
	readonly kind: string;
	readonly describe: (artifact: ThingId, ctx: Ctx<PiRoamPrincipal>) => Promise<Described>;
}

export const KindsInWords = artifactsPlugin.registry<KindInWords, readonly KindInWords[]>("kinds-in-words", {
	version: 1,
});

/** What is said about an artifact, for agents who may change it; none for others. */
export async function talkAbout(
	{ workspace, artifact }: { readonly workspace: WorkspaceId; readonly artifact: ThingId },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<WithTicks<typeof Talk, ["edit"]> | undefined> {
	try {
		return withTicks(await ctx.get(Talk, { workspace, artifact }), "edit");
	} catch (error) {
		if (isChordError(error, "forbidden")) {
			return undefined;
		}

		throw error;
	}
}

/** The comments Pi was sent and hasn't answered, for its prompt: their words came with the message that brought them. */
export function heardText(
	kind: string,
	heard: readonly Pick<Line, "id" | "on" | "part">[],
	piece: Described["piece"],
): string[] {
	return heard.length === 0
		? []
		: [
				`People sent you these comments. Do them, then answer each with ${agentTool(kind, "reply")}. ` +
					`${agentTool(kind, "read")} with \`comment\` shows one again:`,
				...heard.map(({ id, on, part }) => `- comment ${id} on ${whereOf(part, piece(on))}`),
			];
}

/** Every comment in a line, for an outline of the artifact. */
export function commentsText(comments: readonly Line[]): string[] {
	return comments.map(
		({ id, on, part, first, count, resolved, heard }) =>
			`Comment ${id} on ${part.name || "the whole"} of ${on}${resolved ? " (resolved)" : ""}` +
			`${heard || resolved ? "" : " (not sent to you yet)"}: ${first.by.name}: ${first.text}` +
			(count === 1 ? "" : ` (${String(count - 1)} replies)`),
	);
}

export function whereOf({ name, path }: Part, piece: string): string {
	return path === "" ? piece : `the part "${name}" of ${piece}`;
}

/** A thread in the words of who wrote in it, Pi's as `you`. */
export function threadText(kind: string, comment: string, { first, earlier, last }: Thread): string {
	const read = agentTool(kind, "read");

	return [
		saidText(first),
		...(earlier === 0
			? []
			: [`(${String(earlier)} earlier replies left out; ${read}({ comment: "${comment}", last: 100 }) shows more)`]),
		...last.map(saidText),
	].join("\n");
}

function saidText({ by, text }: Said): string {
	return `${by.agent ? "you" : by.name}: ${text}`;
}
