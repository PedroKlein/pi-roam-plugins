// The plugin in a session: its agents' tools work inside its box.
import { type Context, contribute, defineFacet, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import {
	Connection,
	type ConnectionFetch,
	connectionFetch,
	openProcess,
	RemoteExecutionEnv,
	WorkerRuntime,
} from "@earendil-works/pi-roam/v1/worker";
import { MachineEnvs } from "@earendil-works/pi-roam/v1/worker/environments";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Box, type BoxId, Sandbox, type Ticket } from "./contract.ts";
import { sandboxesPlugin } from "./plugin.ts";
import { filesOf, UPLOADS } from "./src/inside.ts";
import { relayed } from "./src/relayed.ts";

const INSTRUCTIONS = `You work in a container made for this session, on a copy of the person's code. You are root there and may install, change
and delete what you need.

- The person's own folder doesn't change. Your work reaches it as a branch when they press "Bring back" in the Sandbox
  tab. They can't see it before that, so whenever you changed something, commit it and end your answer by telling them to
  press "Bring back".
- Commit only your own changes. What was changed or untracked before you began is unfinished work of theirs.
- You can't push or open pull requests from that copy: it has no remote, whatever the original has, and no keys or
  sign-ins of theirs are here. They can push the branch once it is brought back. If \`git remote -v\` does show one,
  another plugin set the repository up: then push your work there, as "Bring back" doesn't cover it.
- After a while without work the container is replaced. Only /work and /root are kept: running programs and packages
  installed elsewhere are gone. If something is needed every time, suggest adding it to the sandbox's setup script.`;

interface Open {
	readonly connection: Connection;
	readonly http: ConnectionFetch;
}

export default defineFacet((host, self) => {
	thingHarness(self, Sandbox);

	thingHarness(self, Box, (boxes) =>
		boxes.length === 0 ? {} : { prompt: [{ key: "pedroklein-sandboxes", render: () => INSTRUCTIONS }] },
	);

	contribute(host, sandboxesPlugin.id("envs"), (part) => {
		const runtime = part.registry(WorkerRuntime);

		const opened = part.open(
			async () => Promise.resolve(new Map<string, Open>()),
			(all) => {
				for (const { connection, http } of all.values()) {
					http.close();
					void connection.close();
				}
			},
		);

		/** The last one for each box on a runner: Pi's server gives new ones after it started again. */
		const tickets = new Map<string, Ticket>();

		/** The connection to the box, which runs then. Asked for each time: the server says who may, and starts it again. */
		const ready = async (machine: string, workspace: WorkspaceId, context: Context): Promise<Open> => {
			// `chord` can't be used: Roam reads some files under a context that has no way to the server.
			const inside = await runtime.value.host.root(async (ctx) => {
				const box = withTicks(await ctx.get(Box.contract, { workspace, thing: machine as BoxId }), "reach");

				if (box === undefined) {
					throw new Error("This session may not work in the sandbox");
				}

				return box.ready({}, ctx);
			}, context);

			if ("relay" in inside) {
				tickets.set(machine, inside.relay);
			}

			const known = opened.value.get(machine);

			if (known !== undefined) {
				return known;
			}

			const connection = new Connection(
				"relay" in inside
					? { transport: async (...at) => relayed(tickets.get(machine) ?? inside.relay, ...at) }
					: { command: inside.inside },
			);

			const made = { connection, http: connectionFetch(connection) };
			opened.value.set(machine, made);

			return made;
		};

		part.contribute(MachineEnvs, [
			{
				kind: Box.name,
				env: async (machine, workspace, { folder }, context) => {
					// Roam's tools say only that there is no environment when this fails. This way they say why.
					const { connection } = await ready(machine, workspace, context).catch((error: unknown) => ({
						connection: new Connection({ command: async () => Promise.reject(error as Error) }),
					}));

					return new RemoteExecutionEnv({ connection, id: filesOf(machine), cwd: folder });
				},
				process: async (machine, workspace, { folder }, options, context) =>
					openProcess((await ready(machine, workspace, context)).connection, { ...options, cwd: folder }),
				fetch: async (machine, workspace, input, init, context) =>
					(await ready(machine, workspace, context)).http.fetch(input, init),
				uploads: async () => Promise.resolve(UPLOADS),
			},
		]);
	});
});
