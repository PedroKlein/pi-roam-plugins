// The decks in the main agent's prompt, short: how to answer comments, and what a page found wrong. The comments
// themselves come with messages.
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

						const slides = can.slides.value;

						if (run !== undefined) {
							await chord(async (ctx) => can.hear({ run }, ctx), context);
						}

						return [
							`Presentation "${ref.name.value}" (${thing}).`,
							answeringText(DeckKind.name),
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
