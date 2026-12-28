// The plugin in a session: the tools of a run's agents work inside its container.
import { type Context, contribute, defineFacet, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import {
	Connection,
	type ConnectionFetch,
	connectionFetch,
	openProcess,
	RemoteExecutionEnv,
	remoteUploadsDir,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { MachineEnvs } from "@earendil-works/pi-roam/v1/worker/environments";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Container, type ContainerId } from "./contract.ts";
import { containersPlugin } from "./plugin.ts";
import { connecting, filesOf } from "./src/connection.ts";

interface Open {
	readonly connection: Connection;
	readonly http: ConnectionFetch;
}

export default defineFacet((host, self) => {
	thingHarness(self, Container);

	contribute(host, containersPlugin.id("envs"), (part) => {
		const runtime = part.registry(WorkerRuntime);

		const open = part.open(
			async () => Promise.resolve(new Map<string, Open>()),
			(all) => {
				for (const { connection, http } of all.values()) {
					http.close();
					void connection.close();
				}
			},
		);

		/** The connection to it, asked for each time, so that only an agent that may work there gets one. */
		const reached = async (machine: string, workspace: WorkspaceId, context: Context): Promise<Open> => {
			const inside = await runtime.value.host.root(async (ctx) => {
				const thing = machine as ContainerId;
				const mine = withTicks(await ctx.get(Container.contract, { workspace, thing }), "reach");

				if (mine === undefined) {
					throw new Error("This session may not work in the container");
				}

				return [...mine.inside.value];
			}, context);

			const known = open.value.get(machine);

			if (known !== undefined) {
				return known;
			}

			const connection = new Connection(connecting(inside));
			const made = { connection, http: connectionFetch(connection) };
			open.value.set(machine, made);

			return made;
		};

		part.contribute(MachineEnvs, [
			{
				kind: Container.name,
				env: async (machine, workspace, { folder }, context) => {
					const { connection } = await reached(machine, workspace, context);

					return new RemoteExecutionEnv({ connection, id: filesOf(machine as never), cwd: folder });
				},
				process: async (machine, workspace, { folder }, options, context) =>
					openProcess((await reached(machine, workspace, context)).connection, { ...options, cwd: folder }),
				fetch: async (machine, workspace, input, init, context) =>
					(await reached(machine, workspace, context)).http.fetch(input, init),
				uploads: async (machine, workspace, context) =>
					remoteUploadsDir(
						await (await reached(machine, workspace, context)).connection.info(context.abortSignal),
					),
			},
		]);
	});
});
