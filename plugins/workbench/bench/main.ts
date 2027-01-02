// The bench: a process of its own, as a plugin's own code may not import Pi Roam's test kit. It reads one request a
// line and answers with lines of JSON: `step`s, then a `result` or an `error`. With `ask` it has a model answer.
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { ServerCommands } from "@earendil-works/pi-roam/v1/server";
import type { Browser, TestServer } from "@earendil-works/pi-roam/v1/testing";
import type { Act } from "../contract.ts";
import type { Screen } from "../src/results.ts";
import { type AgentsOptions, type AskModel, tryAgents } from "./agents.ts";
import { type Before, type BeforeOptions, mentionsOf, rootOf, versionBefore } from "./before.ts";
import { Parts } from "./parts.ts";
import { screenOf, show, still, WINDOW } from "./pictures.ts";
import { type Plugin, pluginAt, withBases } from "./plugins.ts";
import { type RoamOptions, tryRoam } from "./roam.ts";
import { whatIsMissing } from "./ship.ts";
import { tryPlugin } from "./try.ts";
import { openSaved, type Saved, save, tryUpdate } from "./update.ts";
import { fill, SCENE, signedIn, start, type World } from "./world.ts";

export type Request =
	| { readonly command: "try"; readonly folder: string }
	| ({ readonly command: "update" } & BeforeOptions)
	| ({ readonly command: "agents"; readonly folder: string } & Pick<AgentsOptions, "asks" | "models">)
	| ({ readonly command: "ship"; readonly roam: string } & BeforeOptions)
	| ({ readonly command: "roam" } & Omit<RoamOptions, "step" | "root">)
	| { readonly command: "save"; readonly folder: string }
	| { readonly command: "open"; readonly folder: string; readonly saved: Saved }
	/** These go to the test Pi that `try` left running. */
	| { readonly command: "link" }
	| { readonly command: "screen"; readonly act?: Act };

interface Running {
	readonly server: TestServer;
	readonly world: World;
	readonly parts: Parts;
	browser: Browser | undefined;
}

const tell = (line: object): void => {
	process.stdout.write(`${JSON.stringify(line)}\n`);
};

const step = (text: string): void => {
	tell({ step: text });
};

const asked = new Map<string, (said: unknown) => void>();
let running: Running | undefined;

const askModel: AskModel = async (model, request) =>
	new Promise((done) => {
		const ask = randomUUID();

		asked.set(ask, (said) => {
			done(said as Awaited<ReturnType<AskModel>>);
		});

		tell({ ask, model, request });
	});

async function answer(request: Request): Promise<unknown> {
	switch (request.command) {
		case "try":
			return tryAndKeep(await pluginAt(request.folder));
		case "update":
			return withBefore(request, async (old) => {
				if (old === undefined) {
					throw new Error("There is no version before this one");
				}

				return tryUpdate({ old: old.folder, from: old.from, folder: request.folder, pages: true, step });
			});
		case "agents": {
			const plugin = await pluginAt(request.folder);
			const server = await start(await withBases(plugin.folder));

			try {
				return await tryAgents({ ...request, server, plugin, askModel, step });
			} finally {
				await server.close(context);
			}
		}

		case "ship":
			return withBefore(request, async (old) => {
				const { folder, roam } = request;
				const root = await rootOf(folder);

				return whatIsMissing({ old, folder, root, roam, mentions: await mentionsOf(root), step });
			});
		case "roam":
			return tryRoam({ ...request, root: await rootOf(request.folder), step });
		case "save":
			return save(await pluginAt(request.folder));
		case "open":
			return openSaved(await pluginAt(request.folder), request.saved, true);
		case "link": {
			const { value: commands } = await started().server.host.registry(ServerCommands, context);

			// The one that `pi-roam login` prints, good for one use.
			return { url: await commands.get("owner-link")?.run(context) };
		}

		case "screen":
			return screen(started(), request.act);
	}
}

async function withBefore<T>(options: BeforeOptions, work: (old: Before | undefined) => Promise<T>): Promise<T> {
	const old = await versionBefore(options);

	try {
		return await work(old);
	} finally {
		await old?.forget();
	}
}

/** Tries the plugin and leaves its test Pi running, for a person to look around in. */
async function tryAndKeep(plugin: Plugin): Promise<unknown> {
	step("start");
	const server = await start(await withBases(plugin.folder));

	try {
		const world = await fill(server, plugin, join(plugin.folder, SCENE));
		const tried = await tryPlugin({ world, folder: plugin.folder, step });
		running = { server, world, parts: new Parts(server), browser: undefined };

		return tried;
	} catch (error) {
		await server.close(context);
		throw error;
	}
}

function started(): Running {
	if (running === undefined) {
		throw new Error("No test Pi is running");
	}

	return running;
}

async function screen(pi: Running, act: Act | undefined): Promise<Screen> {
	if (pi.browser === undefined || act?.do === "start") {
		pi.browser ??= await signedIn(pi.server, pi.world.owner);
		await pi.browser.size(WINDOW);
		await show(pi.browser, pi.world.origin, pi.world.views[0] ?? { title: "", path: pi.world.chat });
	} else if (act?.do === "press") {
		const at = { x: act.x, y: act.y, button: "left", clickCount: 1 };
		await pi.browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...at });
		await pi.browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...at });
		await still(pi.browser);
	} else if (act?.do === "type") {
		await pi.browser.call("Input.insertText", { text: act.text });
	}

	return screenOf(pi.browser, pi.parts);
}

async function stop(): Promise<void> {
	await running?.browser?.close();
	await running?.server.close(context);
	process.exit(0);
}

const lines = createInterface({ input: process.stdin });
let work = Promise.resolve();

lines.on("line", (line) => {
	const said = JSON.parse(line) as Request | { readonly answered: string; readonly said: unknown };

	if ("answered" in said) {
		asked.get(said.answered)?.(said.said);
		asked.delete(said.answered);

		return;
	}

	work = work.then(async () => {
		try {
			tell({ result: await answer(said) });
		} catch (error) {
			tell({ error: error instanceof Error ? error.message : String(error) });
		}
	});
});

// The one who started the bench ends it by closing its input.
lines.on("close", () => {
	void work.then(stop);
});
