// What the conversation says of the agent's work on a deck: a card for a deck made or shown, one quiet line for any
// other call.
import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { DeckKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { DeckCard } from "./deck-card.tsx";

const WORDS = {
	slide: ["callDrew", "callDrawing"],
	start: ["callDrew", "callDrawing"],
	remove: ["callDrew", "callDrawing"],
	read: ["callRead", "callReading"],
	source: ["callRead", "callReading"],
	reply: ["callWrote", "callWriting"],
	ask: ["callWrote", "callWriting"],
	look: ["callLookRead", "callLookReading"],
	style: ["callStyled", "callStyling"],
	see: ["callLooked", "callLooking"],
} as const;

export function deckToolCards(self: FacetSelf): void {
	for (const verb of ["make", "show"]) {
		toolCard(self, agentTool(DeckKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message("callMade") }),
			running: () => ({ kind: "tool", verb: messages.message("callMaking") }),
			standalone: true,
			item: DeckCard,
		});
	}

	for (const [verb, [done, running]] of Object.entries(WORDS)) {
		toolCard(self, agentTool(DeckKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message(done) }),
			running: () => ({ kind: "tool", verb: messages.message(running) }),
		});
	}
}
