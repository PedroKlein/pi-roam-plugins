import {
	type Caller,
	type Ctx,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";

export async function thisDevice(ctx: Ctx<PiRoamPrincipal>): Promise<MachineId> {
	return (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId;
}

/** Refuses `caller` unless they may use This device, where the code of a sandbox comes from, in `workspace`. */
export async function checkThisDevice(
	workspace: WorkspaceId,
	caller: Caller,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const device = await thisDevice(ctx);
	const things = await ctx.get(Things, {});
	const at = workspace === PI_WORKSPACE ? await things.pi({}, ctx) : workspace;
	checkMachine(device, caller, await machineAnswer(things, at, device, caller, ctx));
}
