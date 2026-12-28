// The device Pi runs on, where the commands of the engines are.
import type { Ctx, PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import type { MachineHost, MachineKeep } from "@earendil-works/pi-roam/v1/server/environments";

/** Its host, for the server's own commands. */
export async function deviceOf(keep: MachineKeep, ctx: Ctx<PiRoamPrincipal>): Promise<MachineHost> {
	const { value: device } = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing;
	const host = await keep.reach(device as never, ThisDevice.name, ctx);

	if (host === undefined) {
		throw new Error("This device can't be reached");
	}

	return host;
}
