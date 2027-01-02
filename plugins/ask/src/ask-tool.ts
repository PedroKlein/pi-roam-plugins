import {
	agentTool,
	arr,
	described,
	invalid,
	obj,
	opt,
	PersonId,
	SessionRequestReceipt,
	str,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { answered, type CodeModeTool, defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Decide, Meanwhile, Question, ToolsKind } from "../contract.ts";
import { questionsProblem } from "./answers.ts";
import { type Asked, raise, Waiting } from "./waiting.ts";

/** The tool's line in every request, cut after some 120 characters in a Pi with many plugins. */
export const ASK_DESCRIPTION =
	"Ask people to decide, with a form that doesn't block you. Use it instead of pi__things__workspace__ask, and " +
	"instead of listing options in a message.";

export const askTool: CodeModeTool = defineTool({
	name: agentTool(ToolsKind.name, "ask"),
	description:
		"Shows people in this session a form with your questions and returns a receipt at once. The answers come to this " +
		"conversation later as a message: don't wait or poll. Go on with work that doesn't depend on them, or end your " +
		"turn. Never act on a guess of an answer that is still open. Ask questions that belong together in one call, and " +
		"unrelated ones in calls of their own, so each can be answered when the person is ready. People can always write " +
		'an answer of their own, so add no "Other" option. Put long analysis in your message before the call, not in the ' +
		"form, and don't list the options again after it: that pushes the form out of sight. Give each option a picture " +
		"when the choice is about how code is organised (files), where data lives or how parts connect (diagram), or what " +
		"a screen shows (wireframe). When someone wants an option changed, withdraw the form and ask again with the change. No longer need an " +
		"answer? pi__things__workspace__withdraw({ request }).",
	parameters: obj({
		questions: described(arr(Question, { min: 1, max: 10 }), "The form's questions, the most important first."),
		meanwhile: opt(described(Meanwhile, "What you do until they answer, in a few words. Shown on the form.")),
		decide: opt(Decide),
		why: opt(described(str({ max: 4000 }), "Why you ask, when the questions don't make it plain.")),
		to: opt(described(arr(PersonId), "People in this session to ask. Omit to ask the session's recipients.")),
	}),
	structuredOutputSchema: SessionRequestReceipt,
	execute: async ({ questions, meanwhile, decide, why, to }, api, context) => {
		const problem = questionsProblem(questions);

		if (problem !== undefined) {
			throw invalid("args", problem);
		}

		const { conversationId, callId } = api;

		const asked: Asked = {
			input: {
				questions,
				...(meanwhile === undefined ? {} : { meanwhile }),
				...(decide === undefined ? {} : { decide }),
				conversation: conversationKey(conversationId),
			},
			why: why ?? "",
			...(to === undefined ? {} : { to }),
			callId,
		};

		const taskId = await api.commit(
			async (tx) =>
				tx.createTask(Waiting, asked, { ownership: { kind: "conversation" }, conversationId, background: true }),
			context,
		);

		return answered(await raise(asked, { taskId, conversationId }, context));
	},
});
