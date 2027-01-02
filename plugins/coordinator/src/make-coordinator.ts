// Makes a coordinator as the person: a session with a desk in it.
import {
	type Context,
	mayMake,
	type SessionId,
	sessionOf,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { useHost, useMessages, useWatch, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { Desk } from "../contract.ts";
import { messages } from "../messages.ts";

const NO_READ = [] as const;

/** Without `hidden` it is Private where new sessions are. */
export type Make = (
	coordinator: { readonly name: string; readonly hidden?: boolean },
	context: Context,
) => Promise<SessionId>;

/** Makes one in `place`; `undefined` where the person can't start a session. */
export function useMakeCoordinator(place: WorkspaceId): Make | undefined {
	const host = useHost();
	const hold = useWorkspace(place, NO_READ);
	const can = hold.kind === "ready" ? hold.held.can : undefined;
	const makes = useWatch(can?.present?.makes);
	const addDesk = useAddDesk();
	const make = makes !== undefined && mayMake(makes, SessionWorkspace) ? can?.make : undefined;

	if (make === undefined) {
		return undefined;
	}

	return async ({ name, hidden }, context) => {
		const input = hidden === undefined ? {} : { shared: !hidden };
		const { workspace } = await make.makeWorkspace({ kind: SessionWorkspace.name, name, input }, context);
		await host.root(async (ctx) => addDesk(sessionOf(workspace), ctx), context);

		return sessionOf(workspace);
	};
}

/** Makes a session that is there a coordinator. */
export function useAddDesk(): (session: SessionId, context: Context) => Promise<void> {
	const host = useHost();
	const { t } = useMessages(messages);

	return async (session, context) =>
		host.root(async (ctx) => {
			const own = withTicks(await ctx.get(Workspace, { workspace: session }), "make");

			if (own === undefined) {
				throw new Error(t("cantMake"));
			}

			await own.makeThing({ kind: Desk.name, name: t("coordinator"), input: {} }, ctx);
		}, context);
}
