// Where a person is in the tour of a session, and what goes on without them when they press Next.
import { int, Request, RequestInbox, type SessionId } from "@earendil-works/pi-roam/v1";
import { plugin as pluginPage, useAction, useHost, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useEffectEvent, useRef } from "react";
import type { Step } from "../contract.ts";
import { guidePlugin } from "../plugin.ts";
import { isReached, STOPS, type Stop, type TourPlugin } from "./stops.ts";

const At = pluginPage(guidePlugin.name).pageSlot("at", { initial: 0, stored: { version: 1, schema: int() } });

const PAGE = 100;
const LOOK_MS = 400;
const WAIT_MS = 30_000;

export interface Touring {
	/** `undefined` until the agent has come to it. */
	readonly stop: Stop | undefined;
	readonly isFirst: boolean;
	readonly isLast: boolean;
	readonly next: () => Promise<void>;
	readonly back: () => void;
	readonly jump: (to: TourPlugin) => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useTouring(session: SessionId, step: Step, plugins: readonly TourPlugin[]): Touring {
	const host = useHost();
	const action = useAction();
	const [at, setAt] = usePageSlot(At, session);
	const now = useRef(step);
	const stops = STOPS.filter((stop) => plugins.includes(stop.plugin));
	const index = Math.min(at, stops.length - 1);
	const stop = stops[index];

	/** Settles what the agent waits for, the way "Let the agent decide" and Deny do, until it has come to `plugin`. */
	const comeTo = async (plugin: TourPlugin): Promise<boolean> => {
		if (isReached(now.current, plugin)) {
			return true;
		}

		const come = await action.run(async (context) =>
			host.root(async (ctx) => {
				const ends = Date.now() + WAIT_MS;

				while (!isReached(now.current, plugin) && Date.now() < ends) {
					const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: PAGE }, ctx);
					const open = rows.find(({ conversation }) => conversation?.session === session);

					if (open !== undefined) {
						await (await ctx.get(Request, { request: open.request })).decline?.({}, ctx);
					}

					await new Promise((resolve) => {
						setTimeout(resolve, LOOK_MS);
					});
				}
			}, context),
		);

		return come.kind === "done" && isReached(now.current, plugin);
	};

	const go = async (to: number): Promise<void> => {
		const target = stops[to];

		if (target !== undefined && (await comeTo(target.plugin))) {
			setAt(to);
		}
	};

	/** A person who answers in the chat instead of pressing Next is past the stops about it. */
	const follow = useEffectEvent(() => {
		const plugin = stop?.plugin;

		const isAnswered =
			(plugin === "ask" && step !== "begin" && step !== "ask") || (plugin === "guard" && step === "end");

		if (isAnswered && !action.pending) {
			setAt(stops.findLastIndex((each) => each.plugin === plugin) + 1);
		}
	});

	useEffect(() => {
		now.current = step;
		follow();
	}, [step]);

	return {
		stop,
		isFirst: index === 0,
		isLast: index === stops.length - 1,
		next: async () => go(index + 1),
		back: () => {
			setAt(Math.max(0, index - 1));
		},
		jump: async (to) => go(stops.findIndex(({ plugin }) => plugin === to)),
		pending: action.pending,
		error: action.error,
	};
}
