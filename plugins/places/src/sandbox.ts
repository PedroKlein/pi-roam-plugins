import {
	type Ctx,
	callerKeyOf,
	type PiRoamPrincipal,
	type Source,
	ThingsList,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { machineAnswer, machineAvailable, placedLocation } from "@earendil-works/pi-roam/v1/server/environments";
import { type LocalRepo, localRepos } from "./machine.ts";
import { SANDBOX } from "./start-place.ts";

export async function isSandbox(
	workspace: WorkspaceId,
	machine: MachineId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	const things = await ctx.get(Things, {});
	const answer = await things.answerOf({ workspace, thing: machine, callerKey: callerKeyOf({ kind: "server" }) }, ctx);

	return answer?.kind === SANDBOX;
}

/** Those of `repos` that `person` can start a session in through a sandbox, though they may not use This device. */
export async function reposInSandboxes(
	workspace: WorkspaceId,
	repos: readonly string[],
	person: Source & { readonly kind: "person" },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<LocalRepo[]> {
	const things = await ctx.get(Things, {});
	const { list } = await ctx.get(ThingsList, { workspace, kind: SANDBOX, from: "" });
	const listed = await list.watch(ctx);
	const machines = listed.value.rows.map(({ thing }) => thing as MachineId);
	await listed.stop();

	const answers = await Promise.all(
		machines.map(async (machine) => machineAnswer(things, workspace, machine, person, ctx)),
	);

	const usable = machines.filter((_, i) => machineAvailable(person, answers[i]));

	if (usable.length === 0) {
		return [];
	}

	const local = (await localRepos()).filter(({ identity }) => repos.includes(identity));

	const has = async (machine: MachineId, folder: string): Promise<boolean> =>
		placedLocation(workspace, { machine, folder }, ctx).then(
			() => true,
			() => false,
		);

	const found = await Promise.all(
		local.map(async ({ path }) =>
			Promise.all(usable.map(async (machine) => has(machine, path))).then((all) => all.includes(true)),
		),
	);

	return local.filter((_, i) => found[i] === true);
}
