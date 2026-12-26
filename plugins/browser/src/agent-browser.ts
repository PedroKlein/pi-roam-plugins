// agent-browser, run where the session works: one browser per session (`--session pi-<session>`), its JSON answer's
// data, or its error as a plugin error.
import { type Context, PluginError, type Static } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import type { TabRow } from "../contract.ts";
import { browserPlugin } from "../plugin.ts";

/** What agent-browser answered, without its launch details. */
export type Answer = Readonly<Record<string, unknown>>;

/** Runs `agent-browser <args>` in session `session`'s browser through `env`; its answer's data. */
export async function agentBrowser(
	env: ExecutionEnv,
	session: string,
	args: readonly string[],
	context: Context,
): Promise<Answer> {
	let stdout = "";
	let stderr = "";

	const ran = await env.exec(
		["agent-browser", "--session", browserSession(session), "--json", ...args],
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
 * The data of what agent-browser printed, with its `warning` if it gave one (a dialog in the way, another tab active);
 * its error thrown.
 */
export function answerOf(stdout: string, stderr: string, exitCode: unknown): Answer {
	const answer = parsed(stdout);

	if (answer === undefined) {
		throw failure("no-answer", `agent-browser exited ${String(exitCode)}: ${(stderr || stdout).trim()}`);
	}

	if (answer.success !== true) {
		throw failure("refused", `agent-browser: ${typeof answer.error === "string" ? answer.error : "failed"}`);
	}

	const { lifecycle: _lifecycle, ...data } = (answer.data ?? {}) as Record<string, unknown>;

	return typeof answer.warning === "string" ? { ...data, warning: answer.warning } : data;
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

interface Printed {
	success?: unknown;
	data?: unknown;
	error?: unknown;
	warning?: unknown;
}

/** agent-browser's session of Pi session `session`. */
export function browserSession(session: string): string {
	return `pi-${session}`;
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
