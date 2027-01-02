// A script's subagents, by the tools of Roam's own subagents: how each starts, what it came to, also over a restart, and
// how it is stopped.
import { setTimeout as pause } from "node:timers/promises";
import { type Context, type JsonObject, type JsonValue, until, withTicks } from "@earendil-works/pi-roam/v1";
import { type ConversationKey, conversationId } from "@earendil-works/pi-roam/v1/harness";
import type { ToolExecutionApi } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { stopConversation } from "@earendil-works/pi-roam/v1/worker/sessions";

const SPAWN = "pi__subagents__tools__spawn";
const ANSWER = "pi__subagents__tools__answer";
const SEND = "pi__subagents__tools__send";
const STARTS = 3;
const LOOK_AGAIN_MS = 1000;
const LOOKS_AT_SILENCE = 30;

/** A session, and its harness while that is open. */
export interface ScriptHost extends SessionObjects {
	readonly harness: () => OpenHarness | undefined;
}

/** What a subagent came to. */
export interface Outcome {
	readonly text?: string;
	readonly result?: JsonValue;
	readonly error?: string;
}

type Spawn = Readonly<Record<string, unknown>> & { readonly name: string };

/** What the subagent of `args` came to; `again` when a restart may have cut its start or its wait off. */
export async function spawned(
	host: ScriptHost,
	args: Spawn,
	again: boolean,
	api: ToolExecutionApi,
	context: Context,
): Promise<Outcome> {
	const said = await firstAnswer(host, args, again, api, context);

	return again && said.error?.startsWith("Failed") === true ? wentOn(host, args.name, api, context) : said;
}

async function firstAnswer(
	host: ScriptHost,
	args: Spawn,
	again: boolean,
	api: ToolExecutionApi,
	context: Context,
): Promise<Outcome> {
	for (let start = 1; ; start += 1) {
		const key = `spawn-${String(start)}`;

		const { isError, structuredOutput, diagnostics } = await api.executeTool(SPAWN, args as JsonObject, context, {
			key,
		});

		context.abortSignal?.throwIfAborted();

		if (!isError) {
			return structuredOutput as Outcome;
		}

		if (again && (await subagentsOf(host, context)).has(args.name)) {
			return answerAfterRestart(host, args.name, key, api, context);
		}

		if (!again || start === STARTS) {
			return { error: diagnostics.map(({ message }) => message).join("\n") };
		}
	}
}

/** A restart can fail the request a subagent was making; it knows its work, so it is told to go on, once. */
async function wentOn(host: ScriptHost, agent: string, api: ToolExecutionApi, context: Context): Promise<Outcome> {
	const args = { to: agent, message: "Pi Roam restarted while you worked. Go on where you were.", wait: true };
	const { isError, structuredOutput } = await api.executeTool(SEND, args, context, { key: "go-on" });
	context.abortSignal?.throwIfAborted();

	return isError ? answerAfterRestart(host, agent, "go-on", api, context) : (structuredOutput as Outcome);
}

/** A restart cuts off the call that waits for a subagent, not the subagent: this waits for it again. */
async function answerAfterRestart(
	host: ScriptHost,
	agent: string,
	after: string,
	api: ToolExecutionApi,
	context: Context,
): Promise<Outcome> {
	let silent = 0;

	for (let look = 1; ; look += 1) {
		const conversation = (await subagentsOf(host, context)).get(agent);

		if (conversation === undefined) {
			return { error: "A restart came before it started. Run it again." };
		}

		await (await api.conversation(conversationId(conversation), context))?.waitForIdle(context);
		const key = `${after}-answer-${String(look)}`;
		const { isError, structuredOutput } = await api.executeTool(ANSWER, { name: agent }, context, { key });
		context.abortSignal?.throwIfAborted();
		const said = structuredOutput as { state: string; text?: string; result?: JsonValue } | undefined;

		if (isError || said === undefined || said.state === "failed" || said.state === "stopped") {
			return { error: said?.text ?? "Its answer was lost in a restart." };
		}

		if (said.state === "idle" && said.text !== undefined) {
			return said.result === undefined ? { text: said.text } : { result: said.result };
		}

		// Idle without a word: its task is sent once the session is open again.
		silent = said.state === "idle" ? silent + 1 : 0;

		if (silent > LOOKS_AT_SILENCE) {
			return { error: "It ended without an answer." };
		}

		await pause(LOOK_AGAIN_MS, undefined, {
			...(context.abortSignal === undefined ? {} : { signal: context.abortSignal }),
		});
	}
}

/** The session's subagents by name; of a name used again, the newest that isn't archived. */
async function subagentsOf({ agent }: SessionObjects, context: Context): Promise<ReadonlyMap<string, ConversationKey>> {
	const read = withTicks(agent, "read");

	if (read === undefined) {
		return new Map();
	}

	const lists = await Promise.all(
		[read.archivedSubagents, read.subagents].map(async (list) => until(list, () => true, context)),
	);

	return new Map(lists.flatMap(({ rows }) => rows.toReversed().map((row) => [row.name, row.conversation] as const)));
}

export async function freeName(host: ScriptHost, base: string, context: Context): Promise<string> {
	const taken = await subagentsOf(host, context);
	let name = base;

	for (let n = 2; taken.has(name); n += 1) {
		name = `${base}-${String(n)}`;
	}

	return name;
}

export async function stopSubagent(host: ScriptHost, name: string, context: Context): Promise<void> {
	const open = host.harness();
	const conversation = (await subagentsOf(host, context)).get(name);

	if (open !== undefined && conversation !== undefined) {
		await stopConversation(open, conversation, context);
	}
}
