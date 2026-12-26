// What the main chat says, as text for a side chat: who said what, what the agent ran and the start of what came out.
import type { LiveState, Message } from "@earendil-works/pi-roam/v1/worker";

const DIGEST_MAX = 100_000;
const CALL_MAX = 400;
const RESULT_MAX = 800;

/** `messages` of the main chat as lines, the newest `DIGEST_MAX` characters of them. */
export function digest(messages: readonly Message[]): string {
	const lines = messages.flatMap(linesOf);
	let size = 0;
	let first = lines.length;

	while (first > 0 && size + (lines[first - 1]?.length ?? 0) <= DIGEST_MAX) {
		first -= 1;
		size += lines[first]?.length ?? 0;
	}

	const left = first === 0 ? [] : [`(${String(first)} earlier steps left out)`];

	return [...left, ...lines.slice(first)].join("\n\n");
}

/** What the agent of the main chat does at this moment, or `undefined` when it isn't working. */
export function doingNow(live: LiveState | undefined, messages: readonly Message[]): string | undefined {
	if (live?.run === undefined) {
		return undefined;
	}

	const calls = messages.flatMap((message) =>
		message.role === "assistant" ? message.content.filter((part) => part.type === "toolCall") : [],
	);

	const running = (live.tools ?? [])
		.filter((slot) => slot.status !== "done")
		.map((slot) => {
			const call = calls.find((each) => each.id === slot.callId);

			const output =
				slot.output === undefined ? "" : `\nIts output so far ends with: ${slot.output.slice(-RESULT_MAX)}`;

			return `- ${slot.name} ${cut(JSON.stringify(call?.arguments ?? {}), CALL_MAX)}${output}`;
		});

	return running.length === 0 ? "It is thinking or writing." : `It is running:\n${running.join("\n")}`;
}

function linesOf(message: Message): string[] {
	switch (message.role) {
		case "user":
			return said("person", textOf(message.content));
		case "assistant":
			return message.content.flatMap((part) => {
				if (part.type === "text") {
					return said("agent", part.text);
				}

				return part.type === "toolCall"
					? [`[agent runs ${part.name}] ${cut(JSON.stringify(part.arguments), CALL_MAX)}`]
					: [];
			});
		case "toolResult":
			return [`[${message.isError ? "failed" : "result"}] ${cut(textOf(message.content), RESULT_MAX)}`];
		case "system":
			return [];
	}
}

function said(who: string, text: string): string[] {
	return text.trim() === "" ? [] : [`[${who}] ${text.trim()}`];
}

function textOf(content: string | readonly { readonly type: string }[]): string {
	return typeof content === "string"
		? content
		: content.flatMap((part) => ("text" in part && typeof part.text === "string" ? [part.text] : [])).join("\n");
}

function cut(text: string, max: number): string {
	return text.length > max ? `${text.slice(0, max)}…` : text;
}
