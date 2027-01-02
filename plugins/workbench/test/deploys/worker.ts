// The agents' tools on a board.
import { arr, contribute, defineFacet, described, obj, str } from "@earendil-works/pi-roam/v1";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, thingTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { BoardId, BoardKind, Deploy } from "./contract.ts";
import { deploysPlugin } from "./plugin.ts";

const Board = described(BoardId, "The board's id.");

export default defineFacet((host) => {
	contribute(host, deploysPlugin.id("agent"), (self) => {
		thingTools(self, BoardKind, {
			description: "What is live and who each deploy waits for.",
			instructions: "Read the board before you say what is live.",
			tools: () => [
				defineTool({
					name: "read",
					description: "Reads which apps are live and who the others wait for.",
					parameters: obj({ board: Board }),
					structuredOutputSchema: obj({ deploys: arr(Deploy) }),
					replay: "safe",
					execute: async ({ board }, _api, context) =>
						answered(
							await chord(
								async (ctx) => ({
									deploys: (await getThingWith(BoardKind, board, "read", ctx)).deploys.value,
								}),
								context,
							),
						),
				}),
				defineTool({
					name: "start",
					description: "Starts a deploy of an app, which then waits for a person's yes.",
					parameters: obj({
						board: Board,
						app: described(str(), "The app's name."),
						waitsFor: described(str(), "Who has to approve it."),
					}),
					structuredOutputSchema: obj({ started: str() }),
					execute: async ({ board, app, waitsFor }, _api, context) =>
						answered(
							await chord(async (ctx) => {
								await (await getThingWith(BoardKind, board, "change", ctx)).start({ app, waitsFor }, ctx);

								return { started: app };
							}, context),
						),
				}),
			],
		});
	});
});
