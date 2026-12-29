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

/** The sandboxes at `workspace`, those from above too, without the hidden ones. */
export async function sandboxesAt(
	workspace: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<{ readonly machine: MachineId; readonly name: string }[]> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: SANDBOX, from: "" });
	const listed = await list.watch(ctx);
	const rows = listed.value.rows.filter(({ hidden }) => !hidden);
	await listed.stop();

	return rows.map(({ thing, name }) => ({ machine: thing as MachineId, name }));
}

/** Whether `machine` lists `folder`, as the caller of `ctx` reaches it. */
export async function placedAt(
	workspace: WorkspaceId,
	machine: MachineId,
	folder: string,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<boolean> {
	return placedLocation(workspace, { machine, folder }, ctx).then(
		() => true,
		() => false,
	);
}

/** Those of `repos` that `person` can start a session in through a sandbox, though they may not use This device. */
export async function reposInSandboxes(
	workspace: WorkspaceId,
	repos: readonly string[],
	person: Source & { readonly kind: "person" },
	ctx: Ctx<PiRoamPrincipal>,
): Promise<LocalRepo[]> {
	const things = await ctx.get(Things, {});
	const machines = (await sandboxesAt(workspace, ctx)).map(({ machine }) => machine);

	const answers = await Promise.all(
		machines.map(async (machine) => machineAnswer(things, workspace, machine, person, ctx)),
	);

	const usable = machines.filter((_, i) => machineAvailable(person, answers[i]));

	if (usable.length === 0) {
		return [];
	}

	const local = (await localRepos()).filter(({ identity }) => repos.includes(identity));

	const found = await Promise.all(
		local.map(async ({ path }) =>
			Promise.all(usable.map(async (machine) => placedAt(workspace, machine, path, ctx))).then((all) =>
				all.includes(true),
			),
		),
	);

	return local.filter((_, i) => found[i] === true);
}
