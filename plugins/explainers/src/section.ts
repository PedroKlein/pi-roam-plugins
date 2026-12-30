// The explainers in the main agent's prompt: when to make one, how to answer on one, and what a page found wrong. It
// stands before the conversation, so each change of it makes the next request pay for all of that again: what comes and
// goes, such as comments, is in the messages instead.
import { agentTool, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import type { RunOf } from "../artifacts/worker.ts";
import { ExplainerKind, type Piece } from "../contract.ts";

const TOOL = (verb: string): string => agentTool(ExplainerKind.name, verb);

const WHEN =
	"Asked how something works, or to show or explain it, make an explainer instead of an answer with headings, lists or " +
	`tables in the chat: first ${TOOL("make")}, then ${TOOL("look")}. What fits in three sentences needs none.`;

const ANSWERING =
	`Do what comments on it ask. A question for more gets a new ${TOOL("part")} that \`answers\` it, anything else a ` +
	`${TOOL("reply")}. ${TOOL("read")} lists the open ones.`;

export function explainerSection(
	explainers: readonly HeldThing<typeof ExplainerKind>[],
	{ here, agent }: SessionObjects,
	runOf: RunOf,
): PromptSection {
	return {
		key: "pedroklein-explainers",
		render: async ({ conversationId }, context) => {
			if (withTicks(agent, "read")?.main.value !== conversationKey(conversationId)) {
				return undefined;
			}

			const run = await runOf(conversationId, context);
			const session = here.info.value.workspace;

			const texts = await Promise.all(
				explainers
					.filter(({ workspace }) => workspace === session)
					.map(async ({ ref, thing }) => {
						const can = withTicks(ref, "edit");

						if (can === undefined) {
							return [];
						}

						if (run !== undefined) {
							await chord(async (ctx) => can.hear({ run }, ctx), context);
						}

						const pieces = can.pieces.value;

						return [
							`Explainer "${ref.name.value}" (${thing}).`,
							...pieces
								.filter(({ faults }) => faults.length > 0)
								.map(({ id, faults }) => `- wrong on ${titleOf(pieces, id)}: ${faults.join("; ")}`),
						];
					}),
			);

			const there = texts.flat();

			return [WHEN, ...(there.length === 0 ? [] : [ANSWERING, ...there])].join("\n");
		},
	};
}

export function titleOf(pieces: readonly Piece[], id: string): string {
	const piece = pieces.find((each) => each.id === id);

	return piece === undefined ? id : `"${piece.title}" (${id})`;
}
