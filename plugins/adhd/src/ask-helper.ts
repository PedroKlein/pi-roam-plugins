import {
	BACKGROUND_CONTEXT,
	type Context,
	type SessionId,
	withAbortSignal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { useHost } from "@earendil-works/pi-roam/v1/web";
import { Helper } from "../contract.ts";

/** A session whose worker can't start, or runs without this plugin, never answers. */
const REACH_MS = 20_000;
/** Longer than the helper takes to give up on a model twice. */
const ANSWER_MS = 75_000;

type Host = ReturnType<typeof useHost>;

async function helperOf(session: SessionId, ctx: Parameters<Parameters<Host["root"]>[0]>[0]) {
	return withTicks(await ctx.get(Helper, { session }), "send");
}

type HelperHere = NonNullable<Awaited<ReturnType<typeof helperOf>>>;

/** What the helper of `session` answers, `undefined` to those who may not ask it. Rejects when it takes too long. */
export async function askHelper<T>(
	host: Host,
	session: SessionId,
	ask: (helper: HelperHere, ctx: Context) => Promise<T>,
): Promise<T | undefined> {
	const limit = new AbortController();

	const giveUp = () => {
		limit.abort();
	};

	let timer = setTimeout(giveUp, REACH_MS);

	try {
		return await host.root(
			async (ctx) => {
				const helper = await helperOf(session, ctx);
				clearTimeout(timer);
				timer = setTimeout(giveUp, ANSWER_MS);

				return helper && ask(helper, ctx);
			},
			withAbortSignal(limit.signal, BACKGROUND_CONTEXT),
		);
	} finally {
		clearTimeout(timer);
	}
}
