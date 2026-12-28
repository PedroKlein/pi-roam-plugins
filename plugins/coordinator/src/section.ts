// What the coordinator's main agent is told in its prompt. A tool's own instructions are only read when asked for.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { INSTRUCTIONS } from "./words.ts";

/** How a coordinator works, for the main agent alone: a subagent does what it was told to. */
export function coordinatorSection({ agent }: SessionObjects): PromptSection {
	return {
		key: "pedroklein-coordinator",
		render: ({ conversationId }) =>
			withTicks(agent, "read")?.main.value === conversationKey(conversationId) ? INSTRUCTIONS : undefined,
	};
}
