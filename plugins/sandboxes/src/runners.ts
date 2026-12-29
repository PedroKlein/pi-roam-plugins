// The other computers of this Pi: who may be one, which of them are connected, and the door they come in by.
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
// eslint-disable-next-line no-restricted-imports -- docs/plugins.md of Pi Roam names it as the one import from there.
import { pluginFile } from "@earendil-works/chord/plugins";
import {
	arr,
	BACKGROUND_CONTEXT,
	bool,
	contribute,
	eq,
	type FacetHost,
	int,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	query,
	reportError,
	str,
	union,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { Http, ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { RunnerNow, Runners } from "../contract.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { versionOf } from "./docker.ts";
import type { RunnerHub, RunnerSocket } from "./hub.ts";
import { Boxes } from "./kept.ts";
import type { Relay } from "./relay.ts";

const CODE_MS = 10 * 60_000;
const FRAME_MAX = 32 * 1024 * 1024;

const RunnerRows = sandboxesPlugin.table("known-runners", {
	version: 1,
	columns: { name: str(), tokenHash: str(), seenAt: int() },
	key: ["name"],
});

/** For the plugin's own server code: it checks no caller. */
export const RunnerNames = sandboxesPlugin.local("runner-names", {
	version: 1,
	params: {},
	members: {
		list: arr(RunnerNow),
		invite: method(obj({}), obj({ code: str() })),
		/** The token of a runner that came with a good code. */
		join: method(obj({ name: str(), code: str() }), union([str(), nul()])),
		knows: method(obj({ name: str(), token: str() }), bool()),
		changed: method(obj({ name: str(), isConnected: bool() })),
		remove: method(obj({ name: str() })),
	},
});

const hashOf = (text: string): string => createHash("sha256").update(text).digest("hex");

/** Five groups of four, to be typed if need be. */
const newCode = (): string => (randomBytes(10).toString("hex").match(/.{4}/gu) ?? []).join("-");

export function serveRunners(host: FacetHost<PiRoamPrincipal>, hub: RunnerHub, relay: Relay): void {
	host.serve(RunnerNames, (_params, self) => {
		const rows = self.table(RunnerRows);
		const known = self.query(rows, query(RunnerRows), 1000);
		const connected = self.writable<readonly string[]>([]);
		const versions = self.writable<Readonly<Record<string, string>>>({});
		const { counts } = self.get(Boxes, {});
		/** The codes nobody used yet, hashed, with when they end. */
		const codes = new Map<string, number>();

		return {
			list: self.derive([known, connected, versions, counts], ([all, on, docker, counted]) =>
				all.map(({ name, seenAt }) => ({
					name,
					seenAt,
					isConnected: on.includes(name),
					docker: docker[name] ?? "",
					sandboxes: counted.find(({ runner }) => runner === name)?.sandboxes ?? 0,
				})),
			),
			invite: async () => {
				const code = newCode();
				codes.set(hashOf(code), Date.now() + CODE_MS);

				return Promise.resolve({ code });
			},
			join: async ({ name, code }, ctx) => {
				const ends = codes.get(hashOf(code)) ?? 0;
				codes.delete(hashOf(code));

				if (ends < Date.now()) {
					return null;
				}

				const token = randomBytes(32).toString("hex");

				await self.tx(async (tx) => {
					tx.put(rows, { name, tokenHash: hashOf(token), seenAt: Date.now() });

					return Promise.resolve();
				}, ctx);

				return token;
			},
			knows: async ({ name, token }, ctx) =>
				self.tx(async (tx) => {
					for await (const row of tx.rows(
						rows,
						query(RunnerRows).where((each) => eq(each.name, name)),
					)) {
						return row.tokenHash === hashOf(token);
					}

					return false;
				}, ctx),
			changed: async ({ name, isConnected }, ctx) => {
				if (connected.value.includes(name) === isConnected) {
					return null;
				}

				connected.set([...connected.value.filter((other) => other !== name), ...(isConnected ? [name] : [])]);

				await self.tx(async (tx) => {
					for await (const row of tx.rows(
						rows,
						query(RunnerRows).where((each) => eq(each.name, name)),
					)) {
						tx.put(rows, { ...row, seenAt: Date.now() });
					}
				}, ctx);

				if (isConnected) {
					void versionOf(hub.engine(name)).then(
						(version) => {
							versions.set({ ...versions.value, [name]: version });
						},
						() => undefined,
					);
				}

				return null;
			},
			remove: async ({ name }, ctx) => {
				await self.tx(async (tx) => {
					tx.delete(rows, { name });

					return Promise.resolve();
				}, ctx);

				hub.drop(name);

				return null;
			},
		};
	});

	thingServer(host, Runners, {
		implement: ({ self }) => {
			const names = self.get(RunnerNames, {});
			const { counts } = self.get(Boxes, {});

			return {
				runners: () => self.derive([names.list], ([list]) => list),
				here: () => self.derive([counts], ([all]) => all.find(({ runner }) => runner === "")?.sandboxes ?? 0),
				invite: async (_args, ctx) => names.invite({}, ctx),
				remove: async (args, ctx) => names.remove(args, ctx),
			};
		},
	});

	contribute(host, sandboxesPlugin.id("runner-door"), (self) => {
		const runtime = self.registry(ServerRuntime);

		self.contribute(Http, {
			routes: {
				[`GET ${sandboxesPlugin.route("runner.mjs")}`]: {
					public: true,
					handler: async () => {
						const file = Buffer.from(await runnerFile());

						return {
							kind: "bytes",
							mime: "text/javascript",
							size: file.length,
							read: async (from, length) => Promise.resolve(file.subarray(from, from + length)),
						};
					},
				},
			},
			sockets: {
				[sandboxesPlugin.route("runner")]: {
					public: true,
					handler: async (socket: RunnerSocket) => hub.accept(socket),
				},
			},
			maxPayload: FRAME_MAX,
		});

		self.onLive(async (live) => {
			await relay.start();

			hub.start({
				join: async (name, code) =>
					runtime.value.host.root(
						async (ctx) => (await (await ctx.get(RunnerNames, {})).join({ name, code }, ctx)) ?? undefined,
						BACKGROUND_CONTEXT,
					),
				knows: async (name, token) =>
					runtime.value.host.root(
						async (ctx) => (await ctx.get(RunnerNames, {})).knows({ name, token }, ctx),
						BACKGROUND_CONTEXT,
					),
				changed: (name, isConnected) => {
					runtime.value.host
						.root(async (ctx) => {
							await (await ctx.get(RunnerNames, {})).changed({ name, isConnected }, ctx);

							if (isConnected) {
								await (await ctx.get(Boxes, {})).tend({ at: Date.now() }, ctx);
							}
						}, BACKGROUND_CONTEXT)
						.catch((error: unknown) => {
							if (live.abortSignal?.aborted !== true) {
								reportError(`${sandboxesPlugin.name}: noting the runner ${name} failed`, error, live);
							}
						});
				},
			});

			try {
				await untilAborted(live);
			} finally {
				hub.close();
				await relay.end();
			}
		});
	});
}

/** The runner as one file for any Node with WebSocket: link.ts, then main.ts without its import of that. */
async function runnerFile(): Promise<string> {
	const [link, main] = await Promise.all([
		readFile(pluginFile("src/runner/link.ts"), "utf8"),
		readFile(pluginFile("src/runner/main.ts"), "utf8"),
	]);

	return stripTypeScriptTypes(`${link}\n${main.replace(/^import .* from "\.\/link\.ts";$/mu, "")}`);
}
