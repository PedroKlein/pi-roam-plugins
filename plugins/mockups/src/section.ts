// The mockups in the main agent's prompt, short: how to answer comments, what people picked, and what a page found wrong.
// The comments themselves come with messages.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { answeringText, type RunOf } from "../artifacts/worker.ts";
import { MockupKind, type Pick, type Screen } from "../contract.ts";

type Held = HeldThing<typeof MockupKind>;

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

					const { picks } =
						run === undefined ? { picks: [] } : await chord(async (ctx) => can.hear({ run }, ctx), context);

					return [
						`Mockup "${mockup.ref.name.value}" (${mockup.thing}).`,
						answeringText(MockupKind.name),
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
