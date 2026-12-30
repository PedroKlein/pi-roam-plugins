// Ends a session of Guide's: deletes it, and with it what its agent was let in on.
import { PI_WORKSPACE, type SessionId, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import { homePath, navigate, useAction, useHost, useLinks } from "@earendil-works/pi-roam/v1/web";
import type { Setup } from "../contract.ts";
import { GuideApp } from "../contract.ts";
import type { Shown } from "./route.ts";

export interface Ending {
	/** Deletes the session and shows Guide's page of `then`. */
	readonly remove: (then?: Shown) => Promise<void>;
	/** Takes the agent's right to change what it set up back, and opens that. */
	readonly open: (made: Setup) => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useEnding(session: SessionId): Ending {
	const host = useHost();
	const links = useLinks();
	const action = useAction();
	const workspace = session as string as WorkspaceId;

	const remove = async (then?: Shown): Promise<void> => {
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

	const open = async (made: Setup): Promise<void> => {
		const thing = made.kind === "gateway" ? made.thing : undefined;

		const ended = await action.run(async (context) =>
			host.root(async (ctx) => {
				const at = await ctx.get(Workspace, { workspace: made.kind === "gateway" ? PI_WORKSPACE : made.place });
				const party = { kind: "agent", session } as const;
				await withTicks(at, "share")?.unsetRole(thing === undefined ? { party } : { party, thing }, ctx);

				return at.info.value.workspace;
			}, context),
		);

		if (ended.kind === "done") {
			const at = { workspace: ended.value };

			links.open(thing === undefined ? { kind: "workspace", ...at } : { kind: "thing", ...at, thing }, {
				kind: "default",
			});
		}
	};

	return { remove, open, pending: action.pending, error: action.error };
}
