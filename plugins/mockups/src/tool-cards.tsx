// What the conversation says of the agent's work on a mockup: one quiet line for each call.
import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { MockupKind } from "../contract.ts";
import { messages } from "../messages.ts";

const WORDS = {
	make: ["callMade", "callMaking"],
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
} as const;

export function mockupToolCards(self: FacetSelf): void {
	for (const [verb, [done, running]] of Object.entries(WORDS)) {
		toolCard(self, agentTool(MockupKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message(done) }),
			running: () => ({ kind: "tool", verb: messages.message(running) }),
		});
	}
}
