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
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { Desk } from "../contract.ts";
import { messages } from "../messages.ts";

const NO_READ = [] as const;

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
	const nearest = useNearestDefaults(place);
	const addDesk = useAddDesk();
	const make = makes !== undefined && mayMake(makes, SessionWorkspace) ? can?.make : undefined;

	if (make === undefined || nearest.kind !== "ready") {
		return undefined;
	}

	const isHidden = nearest.defaults?.shared === false;

	return async ({ name, hidden = isHidden }, context) => {
		const input = hidden ? { shared: false } : {};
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
