// The scripted agent on a session's worker: a model provider that answers with the story's next answer.
import type { Provider } from "@earendil-works/pi-roam/v1";
import { fauxAssistantMessage, fauxProvider, fauxToolCall, type Message } from "@earendil-works/pi-roam/v1/worker";
import { CHAPTERS_ENV, type Chapter, SCRIPTED_PROVIDER } from "../contract.ts";
import { aside, BESIDE, type Heard, nextOf, type Said } from "./story.ts";

export function scripted(): Provider {
	const faux = fauxProvider({ provider: SCRIPTED_PROVIDER });

	return {
		...faux.provider,
		streamSimple: (model, context, options) => {
			// Written by this plugin's `authorize`.
			const chapters = JSON.parse(options?.env?.[CHAPTERS_ENV] ?? "[]") as readonly Chapter[];
			const heard = context.messages.map(heardOf);

			const tools = context.messages.flatMap((message) =>
				message.role === "system" ? (message.toolsAdded ?? []).map(({ name }) => name) : [],
			);

			faux.setResponses([messageOf(sayTo(heard, tools, chapters))]);

			return faux.provider.streamSimple(model, context, options);
		},
	};
}

/** Only a session's main chat runs code. A side chat has tools that read, a plugin's small request has none. */
function sayTo(heard: readonly Heard[], tools: readonly string[], chapters: readonly Chapter[]): Said {
	if (tools.includes("codemode")) {
		return nextOf(heard, chapters);
	}

	return tools.length > 0 ? BESIDE : aside(heard.at(-1)?.text ?? "");
}

function messageOf(said: Said) {
	return typeof said === "string"
		? fauxAssistantMessage(said)
		: fauxAssistantMessage([fauxToolCall(said.tool, said.args)], { stopReason: "toolUse" });
}

function heardOf(message: Message): Heard {
	const { role, content } = message;
	const parts = typeof content === "string" ? [{ type: "text" as const, text: content }] : content;

	return {
		role,
		text: parts.flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n"),
		calls: parts.some(({ type }) => type === "toolCall"),
		failed: role === "toolResult" && message.isError,
	};
}
