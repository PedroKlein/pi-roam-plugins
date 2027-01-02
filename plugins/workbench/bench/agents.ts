// Whether real models find a plugin's tools from plain requests: each request is a session of its own in the test Pi,
// with the plugin's real tools, and its model's turns are answered by a real model.
import { join } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { type TestServer, testHarness } from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxToolCall, type Message } from "@earendil-works/pi-roam/v1/worker";
import type { AgentsResult, Answer, Ask } from "../src/results.ts";
import type { Plugin } from "./plugins.ts";
import { fill, SCENE } from "./world.ts";

type Said = Extract<Message, { role: "assistant" }>;

/** Has the model with this name answer a request as Pi Roam made it, both as they are. */
export type AskModel = (model: string, request: unknown) => Promise<Said>;

const TURNS_MAX = 12;
const SAID_MAX = 4000;
const READS_MAX = 40_000;
const LIMIT = 6000;

export interface AgentsOptions {
	readonly server: TestServer;
	readonly plugin: Plugin;
	readonly asks: readonly Ask[];
	readonly models: readonly string[];
	readonly askModel: AskModel;
	readonly step: (text: string) => void;
}

export async function tryAgents({
	server,
	plugin,
	asks,
	models,
	askModel,
	step,
}: AgentsOptions): Promise<AgentsResult> {
	const { reads, cut } = await whatAgentsRead(server, plugin);
	const answers: Answer[][] = [];

	for (const [index, ask] of asks.entries()) {
		step(`${String(index + 1)}/${String(asks.length)}`);
		answers.push(await Promise.all(models.map(async (model) => answerOf({ server, plugin, ask, model, askModel }))));
	}

	return {
		models: [...models],
		asks: [...asks],
		answers,
		reads: reads.slice(0, READS_MAX),
		...(cut === undefined ? {} : { cut }),
	};
}

interface OneOptions extends Pick<AgentsOptions, "server" | "plugin" | "askModel"> {
	readonly ask: Ask;
	readonly model: string;
}

async function answerOf({ server, plugin, ask, model, askModel }: OneOptions): Promise<Answer> {
	const harness = await testHarness(server, { plugins: [plugin.folder] }, context);
	const turns: Said[] = [];
	await fill(server, plugin, join(plugin.folder, SCENE), harness.session);

	harness.respond(
		Array.from({ length: TURNS_MAX }, () => async (request: unknown) => {
			const said = await askModel(model, request);
			turns.push(said);

			return said;
		}),
	);

	try {
		await harness.ask(ask.ask, context);
	} catch (error) {
		return answer(turns, plugin, ask, error instanceof Error ? error.message : String(error));
	}

	const failed = turns.find(({ stopReason }) => stopReason === "error");

	return answer(turns, plugin, ask, failed === undefined ? undefined : (failed.errorMessage ?? "The model failed"));
}

function answer(turns: readonly Said[], plugin: Plugin, ask: Ask, error: string | undefined): Answer {
	const used = [...new Set(turns.flatMap((turn) => toolsIn(turn, plugin)))];
	const said = (turns.at(-1)?.content ?? []).flatMap((part) => (part.type === "text" ? [part.text] : [])).join("\n");

	const right =
		error === undefined &&
		ask.uses.every((tool) => used.includes(tool)) &&
		(ask.avoids ?? []).every((tool) => !used.includes(tool)) &&
		(ask.says === undefined || said.toLowerCase().includes(ask.says.toLowerCase()));

	return {
		right,
		used,
		said: said.slice(0, SAID_MAX),
		...(error === undefined ? {} : { error: error.slice(0, SAID_MAX / 2) }),
		cost: turns.reduce((sum, { usage }) => sum + usage.cost.total, 0),
	};
}

/** The plugin's tools that a turn called, by their short names, from a script or by themselves. */
function toolsIn({ content }: Said, { name }: Plugin): string[] {
	const start = `${name.replaceAll(".", "__").replaceAll("-", "_")}__`;

	return content.flatMap((part) => {
		if (part.type !== "toolCall") {
			return [];
		}

		const code = typeof part.arguments["code"] === "string" ? part.arguments["code"] : "";
		const called = [part.name, ...[...code.matchAll(/tools\.(\w+)\s*\(/g)].map(([, tool = ""]) => tool)];

		return called.filter((tool) => tool.startsWith(start)).map((tool) => tool.split("__").at(-1) ?? tool);
	});
}

/** The plugin's tools as an agent reads them when it asks for them, and what was left out. */
async function whatAgentsRead(
	server: TestServer,
	plugin: Plugin,
): Promise<{ readonly reads: string; readonly cut: AgentsResult["cut"] }> {
	const harness = await testHarness(server, { plugins: [plugin.folder] }, context);
	await fill(server, plugin, join(plugin.folder, SCENE), harness.session);

	const run = async (code: string): Promise<string> => {
		harness.respond([
			fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
			fauxAssistantMessage("Done."),
		]);

		await harness.ask("Look", context);

		return (harness.results().at(-1)?.text ?? "").replace(/^[\s\S]*?\nOutput:\n/, "");
	};

	const start = plugin.name.replaceAll(".", "__");
	await run("return 1");

	const spaces = [...(harness.sections().get("codemode") ?? "").matchAll(/^- (\S+?)(?::| \()/gm)]
		.map(([, space = ""]) => space)
		.filter((space) => space.startsWith(`${start}__`));

	const texts: string[] = [];
	let cut: AgentsResult["cut"];

	for (const space of spaces) {
		const text = await run(`return await api(${JSON.stringify(space)})`);

		const names = JSON.parse(
			await run(`return JSON.stringify((await describeNamespace(${JSON.stringify(space)})).tools)`),
		) as (string | { name: string })[];

		const tools = names.map((tool) => (typeof tool === "string" ? tool : tool.name));
		const whole = await run(`return (await api(${tools.map((tool) => JSON.stringify(tool)).join(", ")})).length`);
		texts.push(text);

		if (Number(whole) > LIMIT) {
			const hidden = tools.filter((tool) => !text.includes(`tools.${tool}(args`));

			cut = {
				characters: Number(whole),
				limit: LIMIT,
				shown: hidden.length > 0 ? "names" : "shorter",
				tools: tools.map((tool) => tool.split("__").at(-1) ?? tool),
			};
		}
	}

	return { reads: texts.join("\n\n"), cut };
}
