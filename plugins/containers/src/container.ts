// A container as a machine of Pi, on the server: its connection, and its end.
import { contribute, type FacetHost, type PiRoamPrincipal } from "@earendil-works/pi-roam/v1";
import {
	Connection,
	connectionFetch,
	placedFolder,
	RemoteExecutionEnv,
	remoteUploadsDir,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import {
	keptTerminals,
	MachineHosts,
	machineGone,
	machineStatus,
} from "@earendil-works/pi-roam/v1/server/environments";
import { Container, type ContainerId } from "../contract.ts";
import { containersPlugin } from "../plugin.ts";
import { Boxes } from "./boxes.ts";
import { connecting, filesOf } from "./connection.ts";

/** Serves the containers, and how the server reaches them. */
export function serveContainer(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Container, {
		making: async ({ thing, input }, ctx) => {
			await (await ctx.get(Boxes, {})).put({ container: thing, box: input }, ctx);
		},
		implement: ({ thing, self }) => {
			const box = self.get(Boxes, {}).all.at(thing);

			return {
				status: machineStatus(self, thing),
				inside: () => self.derive([box], ([{ inside }]) => [...inside]),
			};
		},
		deleted: async (thing, ctx) => {
			await machineGone(thing, ctx);
			await (await ctx.get(Boxes, {})).remove({ container: thing }, ctx);
		},
	});

	contribute(host, containersPlugin.id("connector"), (self) => {
		const boxes = self.get(Boxes, {});

		self.contribute(MachineHosts, {
			kind: Container.name,
			connect: async (machine, context) => {
				const container = machine as unknown as ContainerId;
				const box = await boxes.all.get(container, context);

				if (box === undefined) {
					throw new Error("This container is gone");
				}

				const connection = new Connection(connecting(box.inside));

				try {
					const info = await connection.info(context.abortSignal);
					const env = new RemoteExecutionEnv({ connection, id: filesOf(container), cwd: "/" });
					const home = await placedFolder(env, info.home, context);

					if (!home.ok) {
						throw home.error;
					}

					const http = connectionFetch(connection);

					return {
						host: {
							env,
							hidden: [],
							platform: "posix",
							home: home.value,
							uploads: remoteUploadsDir(info),
							terminals: keptTerminals(connection),
							fetch: async (input, init) => http.fetch(input, init),
						},
						close: () => {
							http.close();
							void connection.close();
						},
					};
				} catch (error) {
					void connection.close();
					throw error;
				}
			},
		});
	});
}
