// A sandbox as people pick it: a machine that shows the folders of This device, for a session to start on a copy of one.
// Nothing runs there. Before its first step a session moves to a box of its own (settle.ts).
import {
	type Context,
	contribute,
	type FacetHost,
	type FolderPath,
	type PiRoamPrincipal,
	str,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { type ExecutionEnv, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import {
	MachineConnections,
	MachineHosts,
	machineGone,
	machineStatus,
	reconnectMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { FIRST_MAKING, Making, Sandbox, type SandboxId } from "../contract.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { inWords } from "./box.ts";
import { imageFor } from "./docker.ts";
import { emptyEnv } from "./empty-env.ts";
import type { RunnerHub } from "./hub.ts";
import { RunnerNames } from "./runners.ts";
import { checkThisDevice, thisDevice } from "./this-device.ts";

/** A folder that isn't on This device. A session that starts below it starts empty. */
const NOWHERE = "/pi-sandbox";

const LISTING = [
	"absolutePath",
	"joinPath",
	"canonicalPath",
	"fileInfo",
	"listDir",
	"openDirReader",
	"openFileSearch",
	"listFiles",
	"exists",
] as const satisfies readonly (keyof ExecutionEnv)[];

const MakingValue = sandboxesPlugin.thingValue(Sandbox, "making", {
	version: 2,
	schema: Making,
	empty: FIRST_MAKING,
	migrate: (old) => ({ ...FIRST_MAKING, ...(old as Omit<Making, "runner">) }),
});

const MakingOf = sandboxesPlugin.local("making-of", {
	version: 1,
	params: { sandbox: str<SandboxId>() },
	members: { making: Making },
});

export const isNowhere = (folder: string): boolean => folder === NOWHERE || folder.startsWith(`${NOWHERE}/`);

export function serveSandbox(host: FacetHost<PiRoamPrincipal>, hub: RunnerHub): void {
	thingServer(host, Sandbox, {
		values: [MakingValue],
		making: async ({ thing, workspace, input, by }, ctx) => {
			if ((input.copies || input.anyone) && (by.kind === "person" || by.kind === "agent")) {
				await checkThisDevice(workspace, by, ctx);
			}

			await MakingValue.start(thing, input, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const making = MakingValue.at(self, thing);

			return {
				status: machineStatus(self, thing),
				making: () => making.value,
				runners: () => self.derive([self.get(RunnerNames, {}).list], ([list]) => list),
				setMaking: async (next, ctx) => {
					const now = making.value.value;

					if ((next.copies && !now.copies) || (next.anyone && !now.anyone)) {
						await checkThisDevice(workspace, caller, ctx);
					}

					await making.update(() => next, ctx);

					return reconnectMachine(thing, ctx).then(() => null);
				},
				prepare: async (tried) => {
					await imageFor(hub.engineOf(tried.runner), tried).catch(inWords);

					return null;
				},
			};
		},
		deleted: machineGone,
	});

	host.serve(MakingOf, ({ sandbox }, self) => ({ making: MakingValue.at(self, sandbox).value }));

	contribute(host, sandboxesPlugin.id("sandbox-machine"), (self) => {
		const runtime = self.registry(ServerRuntime);
		const machines = self.registry(MachineConnections);

		const device = async (context: Context) => {
			const id = await runtime.value.host.root(thisDevice, context);
			const reached = await machines.value.reach(id, ThisDevice.name, context);

			if (reached === undefined) {
				throw new Error("This device can't be reached");
			}

			return reached;
		};

		self.contribute(MachineHosts, {
			kind: Sandbox.name,
			connect: async (machine, context) => {
				const { making } = await runtime.value.host.root(
					async (ctx) => ctx.get(MakingOf, { sandbox: machine as string as SandboxId }),
					context,
				);

				const { copies } = making.value;
				const { home, hidden, platform } = await device(context);

				const none = async (): Promise<ExecutionEnv> =>
					Promise.reject(new Error("Sessions in this sandbox start without a folder"));

				return {
					host: {
						env: listing(`${Sandbox.name}:${machine}`, copies ? async (at) => (await device(at)).env : none),
						home: copies ? home : (NOWHERE as FolderPath),
						hidden,
						platform,
						uploads: `${NOWHERE}/uploads`,
						terminals: {
							open: onlySessions,
							attach: onlySessions,
							list: async () => Promise.resolve([]),
							close: onlySessions,
						},
						fetch: onlySessions,
					},
					close: () => undefined,
				};
			},
		});
	});
}

const onlySessions = async (): Promise<never> =>
	Promise.reject(new Error("Nothing runs here. A session that starts here gets a sandbox of its own."));

/** The folders of This device, to look at and pick, and the empty one that isn't there. */
function listing(id: string, env: (context: Context) => Promise<ExecutionEnv>): ExecutionEnv {
	const looks = Object.fromEntries(
		LISTING.map((name) => [
			name,
			async (...args: readonly unknown[]): Promise<unknown> => {
				const on = await env(args.at(-1) as Context);

				return (on[name] as ((...given: readonly unknown[]) => unknown) | undefined)?.(...args);
			},
		]),
	);

	return emptyEnv(id, { isEmpty: isNowhere, looks, others: onlySessions });
}
