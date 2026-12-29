// The scripted agent on a session's worker: a model provider that answers with the story's next answer.
import type { Provider } from "@earendil-works/pi-roam/v1";
import { fauxAssistantMessage, fauxProvider, fauxToolCall, type Message } from "@earendil-works/pi-roam/v1/worker";
import { CHAPTERS_ENV, type Chapter, SCRIPTED_PROVIDER } from "../contract.ts";
import { aside, type Heard, nextOf, type Said } from "./story.ts";

export function scripted(): Provider {
	const faux = fauxProvider({ provider: SCRIPTED_PROVIDER });

	return {
		...faux.provider,
		streamSimple: (model, context, options) => {
			// Written by this plugin's `authorize`.
			const chapters = JSON.parse(options?.env?.[CHAPTERS_ENV] ?? "[]") as readonly Chapter[];
			const heard = context.messages.map(heardOf);

			const inSession = context.messages.some(
				(message) => message.role === "system" && (message.toolsAdded ?? []).length > 0,
			);

			faux.setResponses([messageOf(inSession ? nextOf(heard, chapters) : aside(heard.at(-1)?.text ?? ""))]);

			return faux.provider.streamSimple(model, context, options);
		},
	};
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
