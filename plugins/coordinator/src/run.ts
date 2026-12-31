// What was said in a thread since its last report, read from its conversation.
import {
	type Ctx,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, AgentKind, type SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";
import { Report } from "../contract.ts";
import { summaryOf } from "./standing.ts";
import { peopleIn } from "./words.ts";

type ServerCtx = Ctx<PiRoamPrincipal>;

const PAGE = 100;
const SAID_MAX = 4000;

/** What happened since an entry: the last entry, the last answer, and what people wrote or answered. */
export interface Since {
	readonly last: number;
	/** Whether the agent did anything. */
	readonly ran: boolean;
	readonly answer: string;
	readonly said: readonly string[];
	/** What people said in threads, as their reports told it here. */
	readonly told: readonly string[];
}

/** Reads the main conversation of `session` after entry `seen`. */
export async function readSince(
	session: SessionId,
	main: SessionSummary["main"],
	seen: number,
	ctx: ServerCtx,
): Promise<Since> {
	const read = withTicks(await ctx.get(AgentConversation, { session, conversation: main }), "read");
	const entries: EntryRecord[] = [];
	let more = read !== undefined;

	while (read !== undefined && more) {
		const minEntry = ((entries.at(-1)?.id ?? seen) + 1) as EntryRecord["id"];
		const page = await read.entries({ minEntry, order: "ascending", limit: PAGE }, ctx);
		entries.push(...(page.items as EntryRecord[]));
		more = page.more;
	}

	return sinceOf(entries, seen);
}

/** Whether a person wrote `words` to `coordinator`, or in one of its threads as a report told. */
export async function wasSaid(coordinator: SessionId, words: string, ctx: ServerCtx): Promise<boolean> {
	const summary = await summaryOf(coordinator, ctx);

	if (summary === null) {
		return false;
	}

	const { said, told } = await readSince(coordinator, summary.main, 0, ctx);

	return [...said, ...told].some((text) => plain(text).includes(plain(words)));
}

const plain = (text: string): string => text.toLowerCase().replaceAll(/\s+/g, " ").trim();

/** Why the main conversation of `session` failed, in its provider's words where there are any. */
export async function failureOf(session: SessionId, main: SessionSummary["main"], ctx: ServerCtx): Promise<string> {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
	const thing = row === undefined ? undefined : idOf(AgentKind, row);

	const agent =
		thing === undefined
			? undefined
			: withTicks(await ctx.get(AgentKind.contract, { workspace: session, thing }), "read");

	const known = agent === undefined ? undefined : await until(agent.conversations, () => true, ctx);
	const run = known?.rows.find(({ conversation }) => conversation === main)?.run;

	return run?.kind === "failed" ? (run.detail ?? run.reason) : "";
}

function sinceOf(entries: readonly EntryRecord[], seen: number): Since {
	const answers = entries.filter((entry) => entry.model?.[0]?.role === "assistant");

	return {
		last: entries.at(-1)?.id ?? seen,
		ran: answers.length > 0,
		answer: textOf(answers.at(-1)),
		said: entries.flatMap((entry) => saidIn(entry) ?? []),
		told: entries.flatMap((entry) => (entry.kind === Report.kind ? (peopleIn(textOf(entry)) ?? []) : [])),
	};
}

/** A person's message, or an answer to a question, which arrives as an entry of the app or of the plugin that asked. */
function saidIn(entry: EntryRecord): string | undefined {
	const author = inputAuthor(entry);
	const text = textOf(entry, author !== undefined);

	if (entry.model?.[0]?.role !== "user" || text === "" || (author !== undefined && author.kind !== "person")) {
		return undefined;
	}

	const cut = text.length > SAID_MAX ? `${text.slice(0, SAID_MAX)}…` : text;

	return author === undefined ? cut : `${author.name}: ${cut}`;
}

/** An entry's words; of an `input`, only what its sender said. */
function textOf(entry: EntryRecord | undefined, input = false): string {
	const content = entry?.model?.[0]?.content ?? "";

	if (typeof content === "string") {
		return content;
	}

	const texts = content.map((part) => (part.type === "text" ? part.text : ""));

	return (input ? saidParts(texts, entry) : texts).join("");
}
