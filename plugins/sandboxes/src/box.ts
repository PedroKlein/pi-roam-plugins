// A session's box as a machine of Pi, on the server: who may do what with it, and the server's connections to it.
import {
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	contribute,
	type FacetHost,
	type FolderPath,
	forbidden,
	invalid,
	obj,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	str,
} from "@earendil-works/pi-roam/v1";
import {
	Connection,
	connectionFetch,
	RemoteExecutionEnv,
	ServerRuntime,
	Things,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import {
	type KeptTerminals,
	keptTerminals,
	MachineHosts,
	machineGone,
	machineStatus,
	reconnectMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { Box, type BoxId, FIRST_MAKING, type Now } from "../contract.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { besideOf, insideOf, WORK } from "./docker.ts";
import { emptyEnv } from "./empty-env.ts";
import { commandHere } from "./engine.ts";
import type { RunnerHub } from "./hub.ts";
import { filesOf, UPLOADS } from "./inside.ts";
import { Boxes, type Kept } from "./kept.ts";
import type { Relay } from "./relay.ts";
import { HELD_MS } from "./runner/link.ts";
import { RunnerNames } from "./runners.ts";
import { checkThisDevice } from "./this-device.ts";

const Home = sandboxesPlugin.thingValue(Box, "home", {
	version: 1,
	schema: obj({ session: str() }),
	empty: { session: "" },
});

const HomeOf = sandboxesPlugin.local("home-of", {
	version: 1,
	params: { box: str<BoxId>() },
	members: { session: str<SessionId>() },
});

export function serveBox(host: FacetHost<PiRoamPrincipal>, hub: RunnerHub, relay: Relay): void {
	thingServer(host, Box, {
		values: [Home],
		making: async ({ thing, workspace }, ctx) => {
			await Home.start(thing, { session: workspace }, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const session = sessionOf(workspace);
			const boxes = self.get(Boxes, {});
			const runners = self.get(RunnerNames, {});

			return {
				status: machineStatus(self, thing),
				now: () =>
					self.derive([boxes.kept.at(session), boxes.running, runners.list], ([box, running, all]) => {
						const runner = all.find(({ name }) => name === box.making.runner);
						const isAway = box.making.runner !== "" && runner?.isConnected !== true;

						return {
							name: box.name,
							making: box.making,
							state: isAway ? "away" : stateOf(box, running.includes(session)),
							problem: isAway ? "" : box.problem,
							source: box.source,
							branch: box.branch,
							seenAt: runner?.seenAt ?? 0,
							backBy: (runner?.seenAt ?? 0) + HELD_MS,
						};
					}),
				parts: () => self.derive([boxes.parts], ([all]) => all.find((one) => one.session === session)?.all ?? []),
				look: async (_args, ctx) => boxes.look({ session }, ctx).catch(inWords),
				bringBack: async (_args, ctx) => {
					if ((await boxes.kept.get(session, ctx))?.making.anyone !== true) {
						await checkThisDevice(workspace, caller, ctx);
					}

					return { branch: await boxes.bringBack({ session }, ctx).catch(inWords) };
				},
				ready: async (_args, ctx) => {
					if (caller.kind !== "agent" || caller.session !== session) {
						throw forbidden("Only the session's own agents work in its sandbox.");
					}

					if (await boxes.ready({ session }, ctx).catch(inWords)) {
						await reconnectMachine(thing, ctx);
					}

					const { runner } = (await boxes.kept.get(session, ctx))?.making ?? FIRST_MAKING;
					const pi = await (await ctx.get(Things, {})).pi({}, ctx);
					const engine = hub.engineOf(runner);
					const inside = insideOf({ engine, pi, session });

					return runner === ""
						? { inside: [...(await commandHere(inside))] }
						: {
								relay: relay.ticketFor(session, async (token, events) =>
									hub.open(runner, inside, token, events),
								),
							};
				},
			};
		},
		deleted: machineGone,
	});

	host.serve(HomeOf, ({ box }, self) => {
		const home = Home.at(self, box);

		return { session: self.derive([home.value], ([{ session }]) => session as SessionId) };
	});

	contribute(host, sandboxesPlugin.id("box-machine"), (self) => {
		const runtime = self.registry(ServerRuntime);

		const asServer = async <T>(
			step: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
			context: Context = BACKGROUND_CONTEXT,
		): Promise<T> => runtime.value.host.root(step, context);

		self.contribute(MachineHosts, {
			kind: Box.name,
			connect: async (machine, context) => {
				const { name, making, filled } = await asServer(async (ctx) => {
					const { session } = await ctx.get(HomeOf, { box: machine as unknown as BoxId });
					const kept = await (await ctx.get(Boxes, {})).kept.get(session.value, ctx);
					const pi = await (await ctx.get(Things, {})).pi({}, ctx);

					return {
						name: { engine: hub.engineOf(kept?.making.runner ?? ""), pi, session: session.value },
						making: kept?.making ?? FIRST_MAKING,
						filled: kept?.filled === true,
					};
				}, context);

				if (!filled) {
					return { host: unmade(machine), close: () => undefined };
				}

				const { engine, session } = name;

				const isRunning = async (): Promise<boolean> =>
					asServer(async (ctx) => (await ctx.get(Boxes, {})).running.value.includes(session));

				const files = new Connection(engine.reaching(async () => besideOf(name, making)));

				const box = new Connection(
					engine.reaching(async () => {
						if (!(await isRunning())) {
							throw new Error("The sandbox is stopped. A message to the agent starts it.");
						}

						return insideOf(name);
					}),
				);

				try {
					await files.info(context.abortSignal);
				} catch (error) {
					void files.close();

					if (engine.runner !== "") {
						void hub
							.back(engine.runner)
							.then(async () => asServer(async (ctx) => reconnectMachine(machine, ctx)));
					}

					throw error;
				}

				const http = connectionFetch(box);

				return {
					host: {
						env: new RemoteExecutionEnv({ connection: files, id: filesOf(machine), cwd: WORK }),
						hidden: [],
						platform: "posix",
						home: WORK as FolderPath,
						uploads: UPLOADS,
						terminals: terminalsIn(box, isRunning, async () =>
							asServer(async (ctx) => (await ctx.get(Boxes, {})).ready({ session }, ctx)),
						),
						fetch: async (input, init) => http.fetch(input, init),
					},
					close: () => {
						http.close();
						void files.close();
						void box.close();
					},
				};
			},
		});
	});
}

const notReady = async (): Promise<never> =>
	Promise.reject(new Error("The sandbox isn't ready yet. A message to the agent makes it."));

/** A box whose container was never made: Roam still lets a session start there, whose first step makes it. */
const unmade = (machine: string) =>
	({
		env: emptyEnv(filesOf(machine), {
			isEmpty: (path) => path === WORK || path.startsWith(`${WORK}/`),
			others: notReady,
		}),
		hidden: [],
		platform: "posix",
		home: WORK as FolderPath,
		uploads: UPLOADS,
		terminals: { open: notReady, attach: notReady, list: async () => Promise.resolve([]), close: notReady },
		fetch: notReady,
	}) as const;

function stateOf(box: Kept, isRunning: boolean): Now["state"] {
	if (box.problem !== "") {
		return "failed";
	}

	if (!box.filled) {
		return "making";
	}

	return isRunning ? "running" : "stopped";
}

/** Opening a terminal starts the box; while it is stopped there are none. */
function terminalsIn(box: Connection, isRunning: () => Promise<boolean>, start: () => Promise<unknown>): KeptTerminals {
	const kept = keptTerminals(box);

	const whileRunning = async (): Promise<KeptTerminals> => {
		if (await isRunning()) {
			return kept;
		}

		// What Roam takes as "this terminal is gone".
		throw Object.assign(new Error("The terminal ended with its sandbox"), { code: "ENOENT" });
	};

	return {
		open: async (options) => {
			await start();

			return kept.open(options);
		},
		attach: async (options) => (await whileRunning()).attach(options),
		list: async (scope) => ((await isRunning()) ? kept.list(scope) : []),
		close: async (scope, id) => (await whileRunning()).close(scope, id),
	};
}

export function inWords(error: unknown): never {
	throw invalid("args", error instanceof Error ? error.message : String(error));
}
