// What a person does to a review from the page: settle it, and tell the agent in the session's own chat.
import { type Context, type SessionId, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type Held, useAction, useHost } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useRef } from "react";
import type { Choice, Finding, Review, ReviewKind } from "../contract.ts";
import { useWords } from "./words.ts";

export const REVIEW_READ = ["review", "memory"] as const;

export type HeldReview = Held<(typeof ReviewKind)["contract"], typeof REVIEW_READ>;

export type Decide = NonNullable<HeldReview["can"]["decide"]>;

export interface Acts {
	readonly pending: boolean;
	readonly error: string | undefined;
	/** Settles one finding. Two picks may be on their way at once, the last one counts. */
	readonly choose: (decide: Decide, id: string, choice: Choice) => void;
	readonly run: (act: (context: Context) => Promise<unknown>) => void;
	/** Settles what is open, posts what is for GitHub and asks the agent for the fixes. */
	readonly settle: (decide: Decide, review: Review, approve?: boolean) => void;
	readonly say: (text: string) => void;
}

export function useActs(session: SessionId): Acts {
	const t = useWords();
	const host = useHost();
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const action = useAction();
	// Apart from the rest: `run` drops a press while a pick is still on its way.
	const picks = useAction();
	const lastPick = useRef<Promise<unknown>>(Promise.resolve());

	const send = async (text: string, context: Context): Promise<void> => {
		if (conversation !== undefined) {
			await host.root(async (ctx) => {
				const feed = await ctx.get(AgentConversation, { session, conversation });
				await withTicks(feed, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
			}, context);
		}
	};

	const run: Acts["run"] = (act) => {
		void action.run(async (context) => {
			await act(context);
		});
	};

	return {
		pending: action.pending,
		error: action.error ?? picks.error,
		choose: (decide, id, choice) => {
			lastPick.current = picks.overlap(async (context) => decide.choose({ id, choice }, context));
		},
		run,
		settle: (decide, { mode, pull }, approve = false) => {
			run(async (context) => {
				await lastPick.current;
				const fixes = await decide.settle({ approve }, context);

				if (fixes.length > 0) {
					const items = fixes.map((finding: Finding) => t("fixItem", finding.title, howOf(finding))).join("\n");
					const words = t(mode === "cut" ? "removeMessage" : "fixMessage", items);
					await send(pull?.mine === true ? `${words}\n${t("pushMessage", pull.number)}` : words, context);
				}
			});
		},
		say: (text) => {
			run(async (context) => send(text, context));
		},
	};
}

function howOf({ fixes, choice }: Finding): string {
	return fixes[choice?.fix ?? 0]?.title ?? "";
}
