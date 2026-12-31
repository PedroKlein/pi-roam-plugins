// What the coordinator's main agent is told in its prompt. A tool's own instructions are only read when asked for.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ConversationId, PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { INSTRUCTIONS } from "./words.ts";

/** Whether `conversation` is the coordinator's own chat: a subagent does what it was told to. */
export const isMain = ({ agent }: SessionObjects, conversation: ConversationId): boolean =>
	withTicks(agent, "read")?.main.value === conversationKey(conversation);

/** How a coordinator works, for its own chat alone. */
export function coordinatorSection(objects: SessionObjects): PromptSection {
	return {
		key: "pedroklein-coordinator",
		render: ({ conversationId }) => (isMain(objects, conversationId) ? INSTRUCTIONS : undefined),
	};
}
