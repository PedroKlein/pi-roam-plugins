// The one tool of Guide's agents: how far they are, which the pane beside the chat shows.
import { type IdOf, nul, obj } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, type CodeModeTool, defineTool, getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { Run, Step } from "../contract.ts";

/** `run` is the one of the agent's own session. */
export function stepTool(run: () => IdOf<typeof Run> | undefined): CodeModeTool {
	return defineTool({
		name: "step",
		description: "Tells the person who is setting something up with you how far you are.",
		parameters: obj({ step: Step }),
		structuredOutputSchema: nul(),
		execute: async (reached, _api, context) => {
			const own = run();

			if (own === undefined) {
				throw new Error("guide: this session has nothing to follow anymore");
			}

			return answered(
				await chord(async (ctx) => (await getThingWith(Run, own, "tell", ctx)).reach(reached, ctx), context),
			);
		},
	});
}
