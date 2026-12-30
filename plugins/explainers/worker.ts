// The plugin on a session's worker: the agents' tools on explainers, what people asked in the agent's prompt, and
// whether the files that parts rest on changed.
import { contribute, defineFacet, until, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { admitBySessionAccess } from "@earendil-works/pi-roam/v1/worker";
import { getThingWith, SessionHarness, thingHarness, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { thingMention } from "@earendil-works/pi-roam/v1/worker/mentions";
import { Studios } from "./artifacts/studio.ts";
import { KindsInWords, runsOf } from "./artifacts/worker.ts";
import { Checking, type ExplainerId, ExplainerKind } from "./contract.ts";
import { explainersPlugin } from "./plugin.ts";
import { changedIn } from "./src/files.ts";
import { EXPLAINER_DESCRIPTION, EXPLAINER_INSTRUCTIONS } from "./src/guide.ts";
import { explainerSection, titleOf } from "./src/section.ts";
import { explainerTools } from "./src/tools.ts";

export default defineFacet((host) => {
	contribute(host, explainersPlugin.id("agent"), (self) => {
		const harness = self.registry(SessionHarness);
		const studios = self.registry(Studios);
		const runOf = runsOf(() => harness.value);

		thingHarness(self, ExplainerKind, (explainers, objects) => ({
			prompt: [explainerSection(explainers, objects, runOf)],
		}));

		thingMention(self, ExplainerKind);

		self.contribute(KindsInWords, {
			kind: ExplainerKind.name,
			describe: async (explainer, ctx) => {
				const { name, pieces } = await getThingWith(ExplainerKind, explainer as ExplainerId, "read", ctx);

				return { name: name.value, piece: (id) => titleOf(pieces.value, id) };
			},
		});

		thingTools(self, ExplainerKind, {
			description: EXPLAINER_DESCRIPTION,
			instructions: EXPLAINER_INSTRUCTIONS,
			tools: (objects) => explainerTools(objects, runOf, () => studios.value),
		});
	});

	host.serve(
		Checking,
		({ session }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			self.retryOn(harness);

			return {
				changed: async ({ explainer }, ctx) => {
					const at = { workspace: session, thing: explainer };
					const can = withTicks(await ctx.get(ExplainerKind.contract, at), "read");
					const running = await until(harness, (now) => now !== undefined, ctx);

					if (running === undefined || can === undefined) {
						return [];
					}

					await running.ready(ctx);
					const main = conversationKey((await running.durable.root(ctx)).id);
					const location = await running.location(main, ctx);
					const env = location === undefined ? undefined : await running.env(location, ctx);

					return env === undefined
						? []
						: [
								...(await changedIn(
									env,
									await until(can.pieces, () => true, ctx),
									await until(can.recordings, () => true, ctx),
									ctx,
								)),
							];
				},
			};
		},
		{ admit: admitBySessionAccess(Checking) },
	);
});
