// What is said about an artifact as Pi reads it, for a kind's tools and prompt and for the messages that bring comments.
import {
	type AnyKind,
	agentTool,
	type Context,
	type Ctx,
	type IdOf,
	idOf,
	invalid,
	isChordError,
	type PiRoamPrincipal,
	type ThingId,
	ThingsList,
	until,
	type WithTicks,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type ConversationId, LiveDoc } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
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

/** Names the run a conversation's agent is in: the same for all its requests until people write again. */
export type RunOf = (conversation: ConversationId, context: Context) => Promise<string | undefined>;

export function runsOf(harness: () => OpenHarness | undefined): RunOf {
	return async (conversation, context) =>
		(await harness()?.durable.snapshot(LiveDoc, conversation, context))?.run?.inputs.join();
}

/** The artifact a tool means when none is given: the newest of its kind there, or else from above. */
export async function newestOf<K extends AnyKind>(
	Kind: K,
	workspace: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<IdOf<K>> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: Kind.name, from: "" });
	const { rows } = await until(list, () => true, ctx);
	const row = rows.findLast(({ from }) => from === null || from === workspace) ?? rows.at(-1);
	const id = row === undefined ? undefined : idOf(Kind, row);

	if (id === undefined) {
		const what = Kind.name.split(".").at(-1) ?? "artifact";

		throw invalid("args", `This session has no ${what} yet: make one with ${agentTool(Kind.name, "make")}.`);
	}

	return id;
}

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

/**
 * How to answer comments, for the prompt of an agent whose artifact may get some. It names none: the prompt stands before
 * the conversation, so each change of it makes the next request pay for all of that again.
 */
export function answeringText(kind: string): string {
	return (
		`What people's comments ask comes with their messages. Do it, then answer each with ${agentTool(kind, "reply")}. ` +
		`${agentTool(kind, "read")} lists the open ones.`
	);
}

/** Every comment in a line, or `comment`'s thread with its `last` words. */
export async function commentsText(
	{
		workspace,
		artifact,
		kind,
	}: { readonly workspace: WorkspaceId; readonly artifact: ThingId; readonly kind: string },
	{ comment, last = 30 }: { readonly comment?: string | undefined; readonly last?: number | undefined },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string[]> {
	const talk = withTicks(await ctx.get(Talk, { workspace, artifact }), "read");

	if (talk === undefined) {
		return [];
	}

	return comment === undefined
		? talk.comments.value.map(lineText)
		: [threadText(kind, comment, await talk.thread({ comment, last }, ctx))];
}

function lineText({ id, on, part, first, count, resolved, heard }: Line): string {
	return (
		`Comment ${id} on ${part.name || "the whole"} of ${on}${resolved ? " (resolved)" : ""}` +
		`${heard || resolved ? "" : " (not sent to you yet)"}: ${first.by.name}: ${first.text}` +
		(count === 1 ? "" : ` (${String(count - 1)} replies)`)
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

function saidText({ by, text, edited }: Said): string {
	return `${by.agent ? "you" : by.name}${edited === undefined ? "" : " (edited)"}: ${text}`;
}
