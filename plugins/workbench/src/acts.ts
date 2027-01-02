// What a person does on the page: run something, open the test Pi, or have the agent in the chat do the rest.
import { type Context, type SessionId, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type Held, useAction, useHost, useLinks } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import type { BenchKind, Run } from "../contract.ts";

export const BENCH_READ = ["title", "folder", "runs", "live"] as const;

export type HeldBench = Held<(typeof BenchKind)["contract"], typeof BENCH_READ>;

export interface Acts {
	/** Undefined for a person who may only look. */
	readonly run: ((run: Run) => void) | undefined;
	readonly stop: () => void;
	readonly open: () => void;
	/** Where the test Pi is, when the browser let no window open. */
	readonly url: string | undefined;
	readonly say: (text: string) => void;
	readonly pending: boolean;
	readonly error: string | undefined;
}

/** `isApart`: on a page without the chat, so saying something goes there. */
export function useActs(session: SessionId, held: HeldBench, isApart = false): Acts {
	const links = useLinks();
	const host = useHost();
	const main = useMainConversation(session);
	const conversation = main.kind === "ready" ? main.main : undefined;
	const action = useAction();
	// Apart from the rest: a run takes long, and nothing else should wait for it.
	const runs = useAction();
	const [url, setUrl] = useState<string>();
	const { use } = held.can;

	const act = (work: (context: Context) => Promise<unknown>): void => {
		void action.run(async (context) => {
			await work(context);
		});
	};

	return {
		pending: action.pending,
		error: action.error ?? runs.error,
		url,
		run:
			use === undefined
				? undefined
				: (run) => {
						void runs.overlap(async (context) => use.run(run, context));
					},
		stop: () => {
			void action.overlap(async (context) => use?.stop({}, context));
		},
		open: () => {
			// Opened while the press still counts as one: browsers refuse a window that comes later.
			const tab = window.open("", "_blank");

			act(async (context) => {
				try {
					const link = await use?.link({}, context);

					if (link === undefined || tab === null) {
						setUrl(link?.url);
					} else {
						tab.opener = null;
						tab.location.href = link.url;
					}
				} catch (error) {
					tab?.close();
					throw error;
				}
			});
		},
		say: (text) => {
			act(async (context) => {
				if (conversation !== undefined) {
					await host.root(async (ctx) => {
						const feed = await ctx.get(AgentConversation, { session, conversation });
						await withTicks(feed, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
					}, context);

					if (isApart) {
						links.open({ kind: "workspace", workspace: session });
					}
				}
			});
		},
	};
}
