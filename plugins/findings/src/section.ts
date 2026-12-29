// The fixes people chose, in the main agent's prompt until each is in: they survive a long conversation and a restart.
import { agentTool, withTicks } from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing, SessionObjects } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Finding, ReviewKind } from "../contract.ts";
import { underWay } from "./review.ts";

type Held = HeldThing<typeof ReviewKind>;

export function findingsSection(reviews: readonly Held[], { here, agent }: SessionObjects): PromptSection {
	return {
		key: "pedroklein-findings",
		render: ({ conversationId }) => {
			// A subagent works on what it was told to.
			if (withTicks(agent, "read")?.main.value !== conversationKey(conversationId)) {
				return undefined;
			}

			const session = here.info.value.workspace;

			const texts = reviews
				.filter(({ workspace }) => workspace === session)
				.flatMap((held) => {
					const review = withTicks(held.ref, "read")?.review.value;
					const chosen = review === undefined ? [] : underWay(review);

					return chosen.length === 0
						? []
						: [
								[
									`People chose these fixes in the review "${held.ref.name.value}" (${held.thing}). Make only these, as they stand here:`,
									...chosen.map(textOf),
									`After each, call ${agentTool(ReviewKind.name, "fixed")} with the lines it took.`,
								].join("\n"),
							];
				});

			return texts.length === 0 ? undefined : texts.join("\n\n");
		},
	};
}

function textOf({ id, title, where, fixes, choice }: Finding): string {
	const fix = fixes[choice?.fix ?? 0];
	const at = where === undefined ? "" : ` (${where.file}${where.line === undefined ? "" : `:${String(where.line)}`})`;

	return `- ${id}: ${title}${at}. Fix: ${fix?.title ?? ""}, about ${String(fix?.lines ?? 0)} lines.`;
}
