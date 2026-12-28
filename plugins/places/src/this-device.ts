import {
	type Ctx,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type Source,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer, machineAvailable } from "@earendil-works/pi-roam/v1/server/environments";

type Asking = Source | { readonly kind: "server" };

/** Refuses `who` unless they may use This device, whose files and accounts the plugin reaches, in `workspace`. */
export async function checkThisDevice(workspace: WorkspaceId, who: Asking, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const { device, caller, answer } = await askedOf(workspace, who, ctx);
	checkMachine(device, caller, answer);
}

export async function mayUseThisDevice(
	workspace: WorkspaceId,
	who: Asking,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	const { caller, answer } = await askedOf(workspace, who, ctx);

	return machineAvailable(caller, answer);
}

async function askedOf(workspace: WorkspaceId, who: Asking, ctx: Ctx<PiRoamPrincipal>) {
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	const caller = who.kind === "person" || who.kind === "agent" ? who : ({ kind: "server" } as const);

	const things = await ctx.get(Things, {});
	const at = workspace === PI_WORKSPACE ? await things.pi({}, ctx) : workspace;

	return { device, caller, answer: await machineAnswer(things, at, device, caller, ctx) };
}
