import {
	type Caller,
	type Ctx,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, RolePersons, Things } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer, machineAvailable } from "@earendil-works/pi-roam/v1/server/environments";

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

/**
 * Whether everyone with a role of their own in `session`, which its starter has, may use This device there. Whoever may
 * use it at Pi itself, such as an owner, also counts where a place has it disabled.
 */
export async function mayUseThisDevice(session: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const device = await thisDevice(ctx);
	const things = await ctx.get(Things, {});
	const pi = await things.pi({}, ctx);
	const { persons } = await ctx.get(RolePersons, { workspace: session });

	const mayAt = async (workspace: WorkspaceId, caller: Caller): Promise<boolean> => {
		const answer = await machineAnswer(things, workspace, device, caller, ctx);

		return answer !== undefined && machineAvailable(caller, answer);
	};

	const each = await Promise.all(
		persons.value.map(async (person) => {
			const caller = { kind: "person", person } as const;

			return (await mayAt(session, caller)) || mayAt(pi, caller);
		}),
	);

	return each.every(Boolean);
}
