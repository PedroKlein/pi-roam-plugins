// agent-browser, run where the session works: one browser per conversation, by its name (`--session <name>`), its JSON
// answer's data, or its error as a plugin error.
import { type Context, PluginError, type SessionId, type Static } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import type { TabRow } from "../contract.ts";
import { browserPlugin } from "../plugin.ts";
import { type SizeName, sizeArgs } from "./sizes.ts";

/** What agent-browser answered, without its launch details. */
export type Answer = Readonly<Record<string, unknown>>;

/** Runs `agent-browser <args>` in browser `browser` through `env`; its answer's data. */
export async function agentBrowser(
	env: ExecutionEnv,
	browser: string,
	args: readonly string[],
	context: Context,
): Promise<Answer> {
	return closedIfHung(async (command) => runOnce(env, browser, command, context), args);
}

async function runOnce(env: ExecutionEnv, browser: string, args: readonly string[], context: Context): Promise<Answer> {
	let stdout = "";
	let stderr = "";

	const ran = await env.exec(
		["agent-browser", "--session", browser, "--json", ...args],
		{
			onOutput: (text, _context, { stream }) => {
				if (stream === "stdout") {
					stdout += text;
				} else {
					stderr += text;
				}
			},
		},
		context,
	);

	if (!ran.ok) {
		throw failure("not-run", `agent-browser didn't run (${ran.error.message}); install it: npm i -g agent-browser`);
	}

	return answerOf(stdout, stderr, ran.value.exitCode);
}

/**
 * The data of what agent-browser printed, with its `warning` if it gave one (a dialog in the way, another tab active)
 * and `launched` if the command started the browser; its error thrown.
 */
export function answerOf(stdout: string, stderr: string, exitCode: unknown): Answer {
	const answer = parsed(stdout);

	if (answer === undefined) {
		throw failure("no-answer", `agent-browser exited ${String(exitCode)}: ${(stderr || stdout).trim()}`);
	}

	if (isHung(answer)) {
		throw failure("hung", "agent-browser: the page didn't answer in time");
	}

	if (answer.success !== true) {
		throw failure("refused", `agent-browser: ${typeof answer.error === "string" ? answer.error : "failed"}`);
	}

	const { lifecycle, ...data } = (answer.data ?? {}) as { lifecycle?: { launched?: unknown } } & Record<
		string,
		unknown
	>;

	return {
		...data,
		...(typeof answer.warning === "string" ? { warning: answer.warning } : {}),
		...(lifecycle?.launched === true ? { launched: true } : {}),
	};
}

/**
 * Runs `args` through `run`. A browser that hung on them (a page that never loads, a client certificate it can't pick)
 * would hold every later command, so it is closed and the next command starts a new one.
 */
export async function closedIfHung(
	run: (args: readonly string[]) => Promise<Answer>,
	args: readonly string[],
): Promise<Answer> {
	try {
		return await run(args);
	} catch (error) {
		if (!(error instanceof PluginError) || error.code !== browserPlugin.id("hung")) {
			throw error;
		}

		await run(["close"]).catch(() => undefined);

		throw failure(
			"hung",
			"agent-browser: the page didn't answer within 30 seconds, so its browser was closed; the next call starts " +
				"a new one. A site that asks for a client certificate hangs like this: an owner can choose an app that picks " +
				"it itself in Global's Settings, Agents' browser app.",
		);
	}
}

/** agent-browser's arguments that answer a dialog; `text` is what a prompt asked for. */
export function dialogArgs(accept: boolean, text: string | undefined): string[] {
	if (!accept) {
		return ["dialog", "dismiss"];
	}

	return ["dialog", "accept", ...(text === undefined ? [] : [text])];
}

/** agent-browser's rows of tabs. */
export function tabsOf(rows: unknown): Static<typeof TabRow>[] {
	if (!Array.isArray(rows)) {
		return [];
	}

	return rows.map((row: unknown) => {
		const tab = (typeof row === "object" && row !== null ? row : {}) as Record<string, unknown>;

		return {
			tab: asText(tab["tabId"]),
			title: asText(tab["title"]),
			url: asText(tab["url"]),
			active: tab["active"] === true,
		};
	});
}

export function asText(value: unknown): string {
	return typeof value === "string" ? value : "";
}

/** Whether a page that doesn't answer holds the browser; agent-browser tells it differently from 0.45 on. */
function isHung({ code, data, error }: Printed): boolean {
	switch (code) {
		case "outcome_unknown":
			return true;
		case "page_wedged":
			// A tab it replaced works again.
			return (data as { replaced?: unknown } | null | undefined)?.replaced !== true;
		default:
			return typeof error === "string" && error.endsWith("waiting for the page to start navigating");
	}
}

interface Printed {
	code?: unknown;
	success?: unknown;
	data?: unknown;
	error?: unknown;
	warning?: unknown;
}

/** The conversation a browser belongs to. */
export interface BrowserOwner {
	readonly session: SessionId;
	readonly conversation: ConversationKey;
}

const MAIN_CONVERSATION = "1";

/** The name of a conversation's browser, agent-browser's `--session`: each subagent has one of its own. */
export function browserName({ session, conversation }: BrowserOwner): string {
	return conversation === MAIN_CONVERSATION ? `pi-${session}` : `pi-${session}-${conversation}`;
}

/** Whether a browser's sign-ins are kept for the next one, and the name they are kept under. */
export interface SignIns {
	readonly name: string;
	readonly keep: boolean;
}

/** How a browser starts: its sign-ins, and the browser app it runs (`null`: agent-browser's own). */
export interface Launch {
	readonly signIns: SignIns;
	readonly app: string | null;
}

/**
 * The arguments every command takes: a browser it starts then has the sign-ins kept and runs the app, and none are
 * saved unless kept.
 */
export function launchArgs({ signIns: { name, keep }, app }: Launch): string[] {
	return [
		...(keep ? ["--restore", name, "--restore-save", "auto"] : ["--restore-save", "never"]),
		...(app === null ? [] : ["--executable-path", app]),
	];
}

/** Starts the browser that `run` runs commands in, unless it runs; answers whether it started it. */
export async function startBrowser(
	run: (args: readonly string[]) => Promise<Answer>,
	size: SizeName,
	launch: Launch,
): Promise<boolean> {
	if ((await run(["stream", "status"]))["connected"] === true) {
		return false;
	}

	if (!launch.signIns.keep) {
		await run(["state", "clear", launch.signIns.name]);
	}

	await run([...launchArgs(launch), ...sizeArgs(size)]);

	return true;
}

function parsed(stdout: string): Printed | undefined {
	const line = stdout.trim().split("\n").at(-1);

	try {
		const value: unknown = JSON.parse(line ?? "");

		return typeof value === "object" && value !== null ? value : undefined;
	} catch {
		return undefined;
	}
}

function failure(id: string, message: string): PluginError {
	return new PluginError(browserPlugin.id(id), message);
}
