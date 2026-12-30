// The mockups in the main agent's prompt, short: which comments it was sent and hasn't answered, what people picked, and
// what a page found wrong. The comments' words came with the message that brought them.
import { type Context, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, chord, LiveDoc, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, OpenHarness, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { heardText, talkAbout } from "../artifacts/worker.ts";
import { MockupKind, type Pick, type Screen } from "../contract.ts";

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

					const screens = can.screens.value;
					const piece = (id: string): string => titleOf(screens, id);
					const wrong = screens.filter(({ faults }) => faults.length > 0);

					const { comments, picks } = await chord(async (ctx) => {
						const talk = await talkAbout({ workspace: session, artifact: mockup.thing }, ctx);

						return run === undefined || talk === undefined
							? { comments: [], picks: [] }
							: { comments: await talk.hear({ run }, ctx), ...(await can.hear({ run }, ctx)) };
					}, context);

					return [
						`Mockup "${mockup.ref.name.value}" (${mockup.thing}), ${String(screens.length)} screens.`,
						...heardText(MockupKind.name, comments, piece),
						...pickTexts(picks, piece),
						...wrong.map(({ id, faults }) => `- wrong on ${id}: ${faults.join("; ")}`),
					];
				}),
			);

			return texts.flat().join("\n") || undefined;
		},
	};
}

function pickTexts(picks: readonly Pick[], titled: (id: string) => string): string[] {
	const byChoice = Map.groupBy(picks, ({ page, section, screen }) => JSON.stringify([page, section, screen]));

	return [...byChoice.values()].flatMap((group) => {
		const [first] = group;

		return first === undefined
			? []
			: [`- picked in "${first.section}": ${titled(first.screen)}, by ${group.map(({ by }) => by.name).join(", ")}`];
	});
}

export function titleOf(screens: readonly Screen[], id: string): string {
	const screen = screens.find((each) => each.id === id);

	return screen === undefined ? id : `${id} (${screen.option ?? screen.title})`;
}
