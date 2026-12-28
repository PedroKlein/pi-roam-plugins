// The way from what is served in a session to its open harness and its main chat.
import { type Context, invalid, type PiRoamPrincipal, type Self, until } from "@earendil-works/pi-roam/v1";
import { conversationId } from "@earendil-works/pi-roam/v1/harness";
import type { Conversation, ConversationId } from "@earendil-works/pi-roam/v1/worker";
import {
	type KnownSettings,
	type OpenHarness,
	SessionHarness,
	SessionSettings,
} from "@earendil-works/pi-roam/v1/worker/harness";

interface MainChat {
	readonly opened: (ctx: Context) => Promise<OpenHarness>;
	readonly known: (ctx: Context) => Promise<KnownSettings>;
	readonly mainOf: (open: OpenHarness, ctx: Context) => Promise<Conversation>;
}

/** The harness, the settings and the main chat of the session that `self` is served in. */
export function mainChat(self: Self<PiRoamPrincipal>): MainChat {
	const harness = self.registry(SessionHarness);
	const settings = self.registry(SessionSettings);

	const known = async (ctx: Context) => {
		const now = await until(settings, (value) => value?.known === true, ctx);

		if (now?.known !== true) {
			throw invalid("args", "the session is closed");
		}

		return now;
	};

	return {
		opened: async (ctx) => {
			const open = await until(harness, (now) => now !== undefined, ctx);

			if (open === undefined) {
				throw invalid("args", "the session is closed");
			}

			await open.ready(ctx);

			return open;
		},
		known,
		mainOf: async (open, ctx) => conversationOf(open, conversationId((await known(ctx)).main), ctx),
	};
}

/** Conversation `id` of a session. */
export async function conversationOf(
	{ durable }: OpenHarness,
	id: ConversationId | undefined,
	ctx: Context,
): Promise<Conversation> {
	const found = id === undefined ? undefined : await durable.conversation(id, ctx);

	if (found === undefined) {
		throw invalid("args", "no such conversation here");
	}

	return found;
}
