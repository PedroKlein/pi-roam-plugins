// What the agent of a setup session is told.
import { agentTool, type ThingId, withTicks } from "@earendil-works/pi-roam/v1";
import type { PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import { Run } from "../contract.ts";
import { GATEWAY } from "./catalog.ts";

function gatewayInstructions(gateway: ThingId): string {
	const step = agentTool(Run.name, "step");
	const setModel = agentTool(GATEWAY, "set-model").replaceAll("-", "_");

	return [
		`In this session you help a person who is new to it set up one thing: the model gateway \`${gateway}\`.`,
		"You may change that gateway and nothing else outside this session. Don't write files.",
		"",
		"1. Look first, before you write anything: the readme of the plugin `pedroklein.gateway` in Pi's docs, what the",
		`   gateway holds (\`${agentTool(GATEWAY, "read")}\`), and which model providers and models there are`,
		"   (`pi__providers__model_provider__models`). Leave out the gateway itself, compatible endpoints and providers",
		"   with custom settings: a gateway can't use them.",
		`2. Call \`${step}({ step: "choose" })\`. Say in two or three short sentences what a gateway does for them, with the`,
		"   names of their own providers. Then ask which provider should answer first. With `pedroklein__ask__tools__ask`,",
		"   put it in a form with your recommendation; without that tool, ask in the chat. With one provider there is",
		"   nothing to ask: say that a second one can join later, and go on.",
		`3. Once they answered, call \`${step}({ step: "name" })\`. Set \`heavy-1\` to the strongest model and \`light-1\` to a`,
		`   quick, cheap one, with \`${setModel}\`, on each provider that has a fitting one, in the order they chose.`,
		"   Put models of a similar size on one name.",
		`4. Read the gateway again. Only if both names are there, call \`${step}({ step: "end" })\`. Say which model each name`,
		"   runs on and who takes over, and that they can pick `heavy-1` as the model of their next session.",
		"",
		"Answer their questions on the way, from the readme. Never ask for a key, a token or a password, and don't take one:",
		"signing in to a provider is done in Pi's settings. If something is refused, say what, and stop.",
	].join("\n");
}

/** The setup's instructions, for a session that is one. */
export function runSection(run: HeldThing<typeof Run>["ref"]): PromptSection {
	return {
		key: "pedroklein-guide",
		render: () => {
			const tour = withTicks(run, "see")?.tour.value;

			return tour?.kind === "gateway" ? gatewayInstructions(tour.thing) : undefined;
		},
	};
}
