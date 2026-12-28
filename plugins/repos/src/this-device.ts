import {
	type Caller,
	type Ctx,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer, machineAvailable } from "@earendil-works/pi-roam/v1/server/environments";

/** Refuses `caller` unless they may use This device, whose folders and accounts the plugin reaches, in `workspace`. */
export async function checkThisDevice(
	workspace: WorkspaceId,
	caller: Caller,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<void> {
	const { device, answer } = await answerFor(workspace, caller, ctx);
	checkMachine(device, caller, answer);
}

export async function mayUseThisDevice(
	workspace: WorkspaceId,
	caller: Caller,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	return machineAvailable(caller, (await answerFor(workspace, caller, ctx)).answer);
}

export async function isThisDevice(machine: MachineId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	return machine === (await deviceOf(ctx));
}

async function deviceOf(ctx: Ctx<PiRoamPrincipal>) {
	return (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
}

async function answerFor(workspace: WorkspaceId, caller: Caller, ctx: Ctx<PiRoamPrincipal>) {
	const device = await deviceOf(ctx);
	const things = await ctx.get(Things, {});
	const at = workspace === PI_WORKSPACE ? await things.pi({}, ctx) : workspace;

	return { device, answer: await machineAnswer(things, at, device, caller, ctx) };
}
