// What the conversation says of the agent's work on design systems: one quiet line for each call.
import { agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { toolCard } from "@earendil-works/pi-roam/v1/web/transcript";
import { SystemKind } from "../contract.ts";
import { messages } from "../messages.ts";

const WORDS = {
	make: ["callSystem", "callSystemWriting"],
	write: ["callSystem", "callSystemWriting"],
	read: ["callSystemRead", "callSystemReading"],
} as const;

export function systemToolCards(self: FacetSelf): void {
	for (const [verb, [done, running]] of Object.entries(WORDS)) {
		toolCard(self, agentTool(SystemKind.name, verb), {
			describe: () => ({ kind: "tool", verb: messages.message(done) }),
			running: () => ({ kind: "tool", verb: messages.message(running) }),
		});
	}
}
