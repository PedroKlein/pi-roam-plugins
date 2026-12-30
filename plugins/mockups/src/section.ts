// The mockups in the main agent's prompt, short: which comments it was sent and hasn't answered, what people picked, and
// what a page found wrong. The comments' words came with the message that brought them.
import { agentTool, type Context, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, chord, LiveDoc, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, OpenHarness, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Heard, MockupKind, type Pick, type Screen } from "../contract.ts";
import { titleOf, whereOf } from "./sent-comments.ts";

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
	const titled = (id: string): string => titleOf(screens, id);
	const wrong = screens.filter(({ faults }) => faults.length > 0);

	return [
		`Mockup "${mockup.ref.name.value}" (${mockup.thing}), ${String(screens.length)} screens.`,
		...(comments.length === 0
			? []
			: [
					`People sent you these comments. Do them, then answer each with ${agentTool(MockupKind.name, "reply")}. ` +
						`${agentTool(MockupKind.name, "read")} with \`comment\` shows one again:`,
				]),
		...comments.map(({ id, screen, part }) => `- comment ${id} on ${whereOf(part)} of ${titled(screen)}`),
		...pickTexts(picks, titled),
		...wrong.map(({ id, faults }) => `- wrong on ${id}: ${faults.join("; ")}`),
	];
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
