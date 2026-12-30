// What the conversation says of the agent's work on an explainer: a card for an explainer made or shown, one quiet line for any
// other call.
import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { ExplainerKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { ExplainerCard } from "./card.tsx";

const WORDS = {
	part: ["callDrew", "callDrawing"],
	remove: ["callDrew", "callDrawing"],
	record: ["callRecorded", "callRecording"],
	check: ["callChecked", "callChecking"],
	read: ["callRead", "callReading"],
	source: ["callRead", "callReading"],
	reply: ["callWrote", "callWriting"],
	look: ["callLookRead", "callLookReading"],
	style: ["callStyled", "callStyling"],
	see: ["callLooked", "callLooking"],
} as const;

export function explainerToolCards(self: FacetSelf): void {
	for (const verb of ["make", "show"]) {
		toolCard(self, agentTool(ExplainerKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message("callMade") }),
			running: () => ({ kind: "tool", verb: messages.message("callMaking") }),
			standalone: true,
			item: ExplainerCard,
		});
	}

	for (const [verb, [done, running]] of Object.entries(WORDS)) {
		toolCard(self, agentTool(ExplainerKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message(done) }),
			running: () => ({ kind: "tool", verb: messages.message(running) }),
		});
	}
}
