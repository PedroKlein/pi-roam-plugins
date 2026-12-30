// The decks in the main agent's prompt, short: which comments it was sent and hasn't answered, and what a page found
// wrong. The comments' words came with the message that brought them.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { heardText, type RunOf, talkAbout } from "../artifacts/worker.ts";
import { DeckKind, type Slide } from "../contract.ts";

export function deckSection(
	decks: readonly HeldThing<typeof DeckKind>[],
	{ here, agent }: SessionObjects,
	runOf: RunOf,
): PromptSection {
	return {
		key: "pedroklein-presentations",
		render: async ({ conversationId }, context) => {
			if (withTicks(agent, "read")?.main.value !== conversationKey(conversationId)) {
				return undefined;
			}

			const run = await runOf(conversationId, context);
			const session = here.info.value.workspace;

			const texts = await Promise.all(
				decks
					.filter(({ workspace }) => workspace === session)
					.map(async ({ ref, thing }) => {
						const can = withTicks(ref, "edit");

						if (can === undefined) {
							return [];
						}

						const slides = can.slides.value;

						const comments = await chord(async (ctx) => {
							const talk = await talkAbout({ workspace: session, artifact: thing }, ctx);

							if (run === undefined || talk === undefined) {
								return [];
							}

							await can.hear({ run }, ctx);

							return talk.hear({ run }, ctx);
						}, context);

						return [
							`Presentation "${ref.name.value}" (${thing}), ${String(slides.length)} slides.`,
							...heardText(DeckKind.name, comments, (id) => titleOf(slides, id)),
							...slides
								.filter(({ faults }) => faults.length > 0)
								.map(({ id, faults }) => `- wrong on ${id}: ${faults.join("; ")}`),
						];
					}),
			);

			return texts.flat().join("\n") || undefined;
		},
	};
}

export function titleOf(slides: readonly Slide[], id: string): string {
	const at = slides.findIndex((each) => each.id === id);

	return at < 0 ? id : `slide ${String(at + 1)}, ${id} (${slides[at]?.title ?? ""})`;
}
