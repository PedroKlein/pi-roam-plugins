// What the conversation says of the agent's work on a mockup: a card for a mockup made or shown, one quiet line for any
// other call.
import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { MockupKind, SystemKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { MockupCard } from "./mockup-card.tsx";

const WORDS = {
	screen: ["callDrew", "callDrawing"],
	start: ["callDrew", "callDrawing"],
	read: ["callRead", "callReading"],
	source: ["callRead", "callReading"],
	parts: ["callRead", "callReading"],
	reply: ["callWrote", "callWriting"],
	ask: ["callWrote", "callWriting"],
	note: ["callWrote", "callWriting"],
	page: ["callDrew", "callDrawing"],
	remove: ["callDrew", "callDrawing"],
	look: ["callSystemRead", "callSystemReading"],
	style: ["callStyled", "callStyling"],
	see: ["callLooked", "callLooking"],
	check: ["callChecked", "callChecking"],
} as const;

const SYSTEM_WORDS = {
	make: ["callSystem", "callSystemWriting"],
	write: ["callSystem", "callSystemWriting"],
	read: ["callSystemRead", "callSystemReading"],
} as const;

export function mockupToolCards(self: FacetSelf): void {
	for (const verb of ["make", "show"]) {
		toolCard(self, agentTool(MockupKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message("callMade") }),
			running: () => ({ kind: "tool", verb: messages.message("callMaking") }),
			standalone: true,
			item: MockupCard,
		});
	}

	for (const [Kind, words] of [
		[MockupKind, WORDS],
		[SystemKind, SYSTEM_WORDS],
	] as const) {
		for (const [verb, [done, running]] of Object.entries(words)) {
			toolCard(self, agentTool(Kind.name, verb), {
				describe: () => ({ kind: "tool", verb: messages.message(done) }),
				running: () => ({ kind: "tool", verb: messages.message(running) }),
			});
		}
	}
}
