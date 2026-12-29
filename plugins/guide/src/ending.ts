// Ends a session of Guide's: deletes it, and with it what its agent was let in on.
import {
	PI_WORKSPACE,
	type SessionId,
	type ThingId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { homePath, navigate, useAction, useHost, useLinks } from "@earendil-works/pi-roam/v1/web";
import { GuideApp } from "../contract.ts";
import type { PluginId } from "./catalog.ts";

export interface Ending {
	/** Deletes the session and shows Guide's page of `then`. */
	readonly remove: (then?: PluginId) => Promise<void>;
	/** Takes the agent's right to change `gateway` back, and opens it. */
	readonly open: (gateway: ThingId) => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useEnding(session: SessionId): Ending {
	const host = useHost();
	const links = useLinks();
	const action = useAction();
	const workspace = session as string as WorkspaceId;

	const remove = async (then?: PluginId): Promise<void> => {
		const ended = await action.run(async (context) =>
			host.root(async (ctx) => {
				const { parent } = (await ctx.get(Workspace, { workspace })).info.value;

				if (parent !== null) {
					await withTicks(await ctx.get(Workspace, { workspace: parent }), "move")?.removeWorkspace(
						{ workspace },
						ctx,
					);
				}
			}, context),
		);

		if (ended.kind === "done") {
			navigate(homePath(then === undefined ? [] : [then], GuideApp));
		}
	};

	const open = async (gateway: ThingId): Promise<void> => {
		const ended = await action.run(async (context) =>
			host.root(async (ctx) => {
				const pi = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
				await withTicks(pi, "share")?.unsetRole({ party: { kind: "agent", session }, thing: gateway }, ctx);

				return pi.info.value.workspace;
			}, context),
		);

		if (ended.kind === "done") {
			links.open({ kind: "thing", workspace: ended.value, thing: gateway });
		}
	};

	return { remove, open, pending: action.pending, error: action.error };
}
