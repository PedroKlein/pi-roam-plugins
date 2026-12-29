// The mockups in the main agent's prompt, short: what people said on them since it last answered, what they picked, and
// what a page found wrong. Comments reach it with a message: those made while it works wait for the next one.
import { agentTool, type Context, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, chord, LiveDoc, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, OpenHarness, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Comment, type Heard, MockupKind, type Pick, type Screen } from "../contract.ts";

type Held = HeldThing<typeof MockupKind>;

/** Names the run a conversation's agent is in: the same for all its requests until people write again. */
export type RunOf = (conversation: ConversationId, context: Context) => Promise<string | undefined>;

export function runsOf(harness: () => OpenHarness | undefined): RunOf {
	return async (conversation, context) =>
		(await harness()?.durable.snapshot(LiveDoc, conversation, context))?.run?.inputs.join();
}

export function mockupSection(mockups: readonly Held[], { here, agent }: SessionObjects, runOf: RunOf): PromptSection {
	return {
		key: "pedroklein-mockups",
		render: async ({ conversationId }, context) => {
			if (withTicks(agent, "read")?.main.value !== conversationKey(conversationId)) {
				return undefined;
			}

			const run = await runOf(conversationId, context);
			const session = here.info.value.workspace;
			const own = mockups.filter((mockup) => mockup.workspace === session);

			const texts = await Promise.all(
				own.map(async (mockup) => {
					const can = withTicks(mockup.ref, "edit");

					if (can === undefined) {
						return [];
					}

					const heard =
						run === undefined ? undefined : await chord(async (ctx) => can.hear({ run }, ctx), context);

					return textOf(mockup, can.screens.value, heard ?? { comments: [], picks: [] });
				}),
			);

			return texts.flat().join("\n") || undefined;
		},
	};
}

function textOf(mockup: Held, screens: readonly Screen[], { comments, picks }: Heard): string[] {
	const titleOf = (id: string): string => {
		const screen = screens.find((each) => each.id === id);

		return screen === undefined ? id : `${id} (${screen.option ?? screen.title})`;
	};

	const wrong = screens.filter(({ faults }) => faults.length > 0);

	return [
		`Mockup "${mockup.ref.name.value}" (${mockup.thing}), ${String(screens.length)} screens.`,
		...(comments.length === 0
			? []
			: [`People said this on it. Answer each with ${agentTool(MockupKind.name, "reply")} once you did it:`]),
		...comments.map((comment) => commentText(comment, titleOf)),
		...pickTexts(picks, titleOf),
		...wrong.map(({ id, faults }) => `- wrong on ${id}: ${faults.join("; ")}`),
	];
}

function commentText({ id, screen, part, said }: Comment, titleOf: (id: string) => string): string {
	const where = part.path === "" ? "the whole screen" : `the part "${part.name}"`;
	const words = said.map(({ by, text }) => `${by.agent ? "you" : by.name}: ${text}`).join(" / ");

	return `- comment ${id} on ${where} of ${titleOf(screen)}. ${words}`;
}

function pickTexts(picks: readonly Pick[], titleOf: (id: string) => string): string[] {
	const byChoice = Map.groupBy(picks, ({ page, section, screen }) => JSON.stringify([page, section, screen]));

	return [...byChoice.values()].flatMap((group) => {
		const [first] = group;

		return first === undefined
			? []
			: [
					`- picked in "${first.section}": ${titleOf(first.screen)}, by ${group.map(({ by }) => by.name).join(", ")}`,
				];
	});
}
