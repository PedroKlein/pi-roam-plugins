import {
	type Caller,
	type Ctx,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";

/** Refuses `caller` unless they may use This device, whose files the settings file is among, in `workspace`. */
export async function checkThisDevice(
	workspace: WorkspaceId,
	caller: Caller,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	const things = await ctx.get(Things, {});
	const at = workspace === PI_WORKSPACE ? await things.pi({}, ctx) : workspace;
	checkMachine(device, caller, await machineAnswer(things, at, device, caller, ctx));
}
