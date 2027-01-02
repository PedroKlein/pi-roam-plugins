// Where a thread works when it was given a folder: on the machine where sessions of the place start.
import { invalid, type SessionId, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	checkMachine,
	machineAnswer,
	machineHome,
	placedLocation,
} from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { agentOf, type ServerCtx } from "./standing.ts";

const thisDevice = async (ctx: ServerCtx): Promise<MachineId> =>
	(await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId;

/** `folder` where sessions of `place` start. Refused when it isn't there, or `coordinator` may not use that machine. */
export async function startFolder(
	folder: string,
	place: WorkspaceId,
	coordinator: SessionId,
	ctx: ServerCtx,
): Promise<Location> {
	const { location: usual } = await nearestDefaults(place, ctx);
	const named = usual?.kind === "folder" ? usual.location.machine : usual?.machine;
	const machine = named ?? (await thisDevice(ctx));
	const agent = { kind: "agent", session: coordinator } as const;
	checkMachine(machine, agent, await machineAnswer(await ctx.get(Things, {}), coordinator, machine, agent, ctx));
	const home = /^~(?=\/|$)/.test(folder) ? await machineHome(place, machine, ctx) : null;

	try {
		return await placedLocation(place, { machine, folder: home === null ? folder : home + folder.slice(1) }, ctx);
	} catch (error) {
		const why = error instanceof Error ? error.message : String(error);
		throw invalid("args", `${folder} can't be used on the machine that sessions here start on: ${why}`);
	}
}

/** Whether `session` works on This device, where the server can look at its folder. */
export async function worksHere(session: SessionId, ctx: ServerCtx): Promise<boolean> {
	const agent = await agentOf(session, ctx);
	const at = agent && (await until(agent.location, () => true, ctx));

	return at?.machine === (await thisDevice(ctx));
}
