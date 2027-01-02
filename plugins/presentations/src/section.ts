// The decks in the main agent's prompt, short: which there are, and how to answer comments. It stands before the
// conversation, so each change of it makes the next request pay for all of that again: what comes and goes is in the
// messages and the tools' answers instead.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { answeringText, type RunOf } from "../artifacts/worker.ts";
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

						if (run !== undefined) {
							await chord(async (ctx) => can.hear({ run }, ctx), context);
						}

						return [`Presentation "${ref.name.value}" (${thing}).`, answeringText(DeckKind.name)];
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
