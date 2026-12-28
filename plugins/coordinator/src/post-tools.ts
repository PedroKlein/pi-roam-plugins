// The coordinator's tools for writing to other coordinators.
import {
	arr,
	type Context,
	type Ctx,
	described,
	obj,
	type PiRoamPrincipal,
	type Reference,
	str,
} from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, type HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Known, type Letter, Post } from "../contract.ts";
import { Posting } from "./posting.ts";

const text = str({ min: 1, max: 20_000 });

const ASKED =
	"Not sent yet. People here now see a card with your message, and only they can send it. Tell them it waits for them, " +
	"don't say that you asked or wrote, and end your turn.";

const withPost = async <T>(
	work: (post: Reference<typeof Post>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	context: Context,
): Promise<T> =>
	chord(async (ctx) => {
		const { principal } = ctx;

		if (principal?.kind !== "worker") {
			throw new Error("Only a session's agents write.");
		}

		return work(await ctx.get(Post, { session: principal.session }), ctx);
	}, context);

type Api = Parameters<Parameters<typeof defineTool>[0]["execute"]>[1];

/** Shows `letter` to people here; the card's task does the rest. */
const ask = async (letter: Letter, api: Api, context: Context): Promise<string> => {
	const { callId, conversationId } = api;

	await api.commit(
		async (tx) =>
			tx.createTask(
				Posting,
				{ letter, callId },
				{ ownership: { kind: "conversation" }, conversationId, background: true },
			),
		context,
	);

	return ASKED;
};

export const postTools: readonly HarnessTool[] = [
	defineTool({
		name: "list_coordinators",
		direct: true,
		scope: "main",
		description: "The coordinators of other places that you can write to.",
		parameters: obj({}),
		structuredOutputSchema: arr(Known),
		execute: async (_args, _api, context) =>
			answered(await withPost(async (post, ctx) => post.known({}, ctx), context)),
	}),
	defineTool({
		name: "write_coordinator",
		direct: true,
		scope: "main",
		description:
			"Writes to the coordinator of another place. People here see your message on a card first, may change it, and " +
			"send it or not. The answer comes to you by itself.",
		parameters: obj({
			to: described(str({ min: 1, max: 200 }), "The other coordinator's place, or its id."),
			message: described(text, "What you tell or ask, for a reader who knows nothing of this chat."),
		}),
		structuredOutputSchema: str(),
		execute: async ({ to, message }, api, context) =>
			answered(
				await ask(
					await withPost(async (post, ctx) => post.write({ to, text: message }, ctx), context),
					api,
					context,
				),
			),
	}),
	defineTool({
		name: "answer_coordinator",
		direct: true,
		scope: "main",
		description: "Answers a message of another coordinator, once. Say all that they need.",
		parameters: obj({ message: described(str(), "The message's id."), answer: text }),
		structuredOutputSchema: str(),
		execute: async ({ message, answer }, api, context) => {
			const letter = await withPost(async (post, ctx) => post.answer({ message, text: answer }, ctx), context);

			return answered(letter === null ? "Sent." : await ask(letter, api, context));
		},
	}),
];
