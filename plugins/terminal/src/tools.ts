// The agents' tools: the apps a person lets them start, and to go on when a terminal ends.
import {
	agentTool,
	arr,
	bool,
	type Ctx,
	described,
	invalid,
	obj,
	opt,
	type PiRoamPrincipal,
	type SessionId,
	str,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	type HeldThing,
	type OpenHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { type App, AppsKind } from "../contract.ts";
import { nearestApps } from "./apps.ts";
import { folderOfRepo } from "./checkouts.ts";
import { Terminals, TerminalTools } from "./roam-terminals.ts";
import { prompted, typeApp } from "./runner.ts";
import { Started, subjectOf } from "./started.ts";
import { type TerminalsHeld, waitFor } from "./waiting.ts";

const named = (verb: string): string => agentTool(AppsKind.name, verb);

/** The prompt keeps only its first 120 characters. */
export const APPS_DESCRIPTION =
	"The commands people saved here (dev server, tests, deploy), and going on when a terminal ends.";

export const APPS_INSTRUCTIONS =
	`For something slow, don't sit and poll: \`${named("wait")}\` wakes you with the last lines when a terminal ends, ` +
	`then end your turn. \`${named("list")}\` says which saved apps you may start with \`${named("start")}\`.`;

const Window = described(str({ min: 1, max: 60 }), "The terminal's number or name.");

type Held = HeldThing<typeof AppsKind>;

export function appTools(
	things: readonly Held[],
	session: SessionId,
	harness: () => OpenHarness | undefined,
): readonly CodeModeTool[] {
	const allowed = (): App[] =>
		nearestApps(things.map(({ ref }) => ({ apps: withTicks(ref, "read")?.apps.value ?? [] })))
			.flatMap(({ apps }) => apps)
			.filter(({ agents }) => agents);

	const opened = (): OpenHarness => {
		const open = harness();

		if (open === undefined) {
			throw invalid("args", "The session is closed.");
		}

		return open;
	};

	const held = async (ctx: Ctx<PiRoamPrincipal>): Promise<TerminalsHeld> => ({
		session,
		terminals: await ctx.get(Terminals, { session }),
		tools: await ctx.get(TerminalTools, { session }),
	});

	return [
		defineTool({
			name: named("list"),
			description: "The saved apps you may start: a name, the command, and whether you are woken when it ends.",
			parameters: obj({}),
			structuredOutputSchema: arr(obj({ name: str(), command: str(), wakes: bool() })),
			replay: "safe",
			execute: async () =>
				Promise.resolve(answered(allowed().map(({ name, command, tells }) => ({ name, command, wakes: tells })))),
		}),
		defineTool({
			name: named("start"),
			description:
				"Starts a saved app in a terminal people see too, or answers the one that runs. With `wakes` you hear when it " +
				"ends: end your turn.",
			parameters: obj({ name: described(str({ min: 1, max: 60 }), "The app's name.") }),
			structuredOutputSchema: Started,
			subject: subjectOf,
			execute: async ({ name }, { conversationId, callId }, context) => {
				const app = allowed().find((each) => each.name === name);

				if (app === undefined) {
					throw invalid("args", `You may start no app named ${name}. ${named("list")} says which.`);
				}

				const open = opened();
				const works = await open.location(conversationKey(conversationId), context);

				if (works === undefined) {
					throw invalid("args", "You work in no folder.");
				}

				const location = await locationOf(open, app, works, context);

				return answered(
					await chord(async (ctx) => {
						const tools = await ctx.get(TerminalTools, { session });
						const { windows } = await tools.list({}, ctx);

						const running = windows.find(
							(window) =>
								window.running &&
								window.name === app.name &&
								window.location.machine === location.machine &&
								window.location.folder === location.folder,
						);

						const { terminal } = running ?? (await tools.open({ key: callId, location, name: app.name }, ctx));

						if (running === undefined) {
							await prompted(tools, terminal, ctx);
						}

						if (app.tells) {
							await waitFor(open, conversationId, await held(ctx), { terminal, pattern: app.pattern }, ctx);
						}

						if (running === undefined) {
							await typeApp(tools, terminal, app.command, ctx);
						}

						return { terminal, name: app.name, wakes: app.tells };
					}, context),
				);
			},
		}),
		defineTool({
			name: named("wait"),
			description:
				"Wakes you with the last lines when what runs in a terminal ends, and already when it prints `pattern`. It " +
				"answers at once: end your turn.",
			parameters: obj({
				window: Window,
				pattern: opt(described(str({ min: 1, max: 300 }), "A regular expression for one line, any case.")),
			}),
			structuredOutputSchema: Started,
			subject: subjectOf,
			execute: async ({ window, pattern }, { conversationId }, context) => {
				const open = opened();

				return answered(
					await chord(async (ctx) => {
						const { windows } = await (await ctx.get(TerminalTools, { session })).list({}, ctx);
						const found = windows.findLast((each) => String(each.window) === window || each.name === window);

						if (found === undefined) {
							throw invalid("args", `There is no terminal ${window}.`);
						}

						if (found.running && found.foreground === undefined && found.foregroundUnknown !== true) {
							throw invalid("args", `Nothing runs in terminal ${window}.`);
						}

						await waitFor(open, conversationId, await held(ctx), { terminal: found.terminal, pattern }, ctx);

						return {
							terminal: found.terminal,
							name: found.name === "" ? `Terminal ${String(found.window)}` : found.name,
							wakes: true,
						};
					}, context),
				);
			},
		}),
	];
}

async function locationOf(
	open: OpenHarness,
	{ repo, name }: App,
	works: Location,
	context: Parameters<typeof chord>[1],
): Promise<Location> {
	if (repo === undefined) {
		return works;
	}

	const env = await open.env(works, context);
	const folder = env === undefined ? undefined : await folderOfRepo(env, works.folder, repo, context);

	if (folder === undefined) {
		throw invalid("args", `${name} opens in ${repo}, which isn't on this machine.`);
	}

	return { ...works, folder: folder as Location["folder"] };
}
