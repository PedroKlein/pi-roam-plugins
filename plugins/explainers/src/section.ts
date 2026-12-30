// The explainers in the main agent's prompt, short: what people pointed at and it hasn't answered, and what a page found
// wrong. The comments' words came with the message that brought them.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { heardText, type RunOf, talkAbout } from "../artifacts/worker.ts";
import { ExplainerKind, type Piece } from "../contract.ts";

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

						const pieces = can.pieces.value;

						const comments = await chord(async (ctx) => {
							const talk = await talkAbout({ workspace: session, artifact: thing }, ctx);

							if (run === undefined || talk === undefined) {
								return [];
							}

							await can.hear({ run }, ctx);

							return talk.hear({ run }, ctx);
						}, context);

						return [
							`Explainer "${ref.name.value}" (${thing}), ${String(pieces.length)} parts.`,
							...heardText(ExplainerKind.name, comments, (id) => titleOf(pieces, id)),
							...(comments.length === 0
								? []
								: ["A question for more is answered with a new part that `answers` it, and needs no reply."]),
							...pieces
								.filter(({ faults }) => faults.length > 0)
								.map(({ id, faults }) => `- wrong on ${id}: ${faults.join("; ")}`),
						];
					}),
			);

			return texts.flat().join("\n") || undefined;
		},
	};
}

export function titleOf(pieces: readonly Piece[], id: string): string {
	const piece = pieces.find((each) => each.id === id);

	return piece === undefined ? id : `"${piece.title}" (${id})`;
}
