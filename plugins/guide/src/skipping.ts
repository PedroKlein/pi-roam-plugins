// Skips what a session waits for: declines its open question, or denies the command it holds.
import { Request, RequestInbox, type SessionId } from "@earendil-works/pi-roam/v1";
import { useAction, useHost } from "@earendil-works/pi-roam/v1/web";

const PAGE = 100;

interface Skipping {
	readonly skip: () => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useSkip(session: SessionId): Skipping {
	const host = useHost();
	const action = useAction();

	const skip = async (): Promise<void> => {
		await action.run(async (context) =>
			host.root(async (ctx) => {
				const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: PAGE }, ctx);
				const open = rows.find(({ conversation }) => conversation?.session === session);

				if (open !== undefined) {
					await (await ctx.get(Request, { request: open.request })).decline?.({}, ctx);
				}
			}, context),
		);
	};

	return { skip, pending: action.pending, error: action.error };
}
