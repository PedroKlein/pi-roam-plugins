// agent-browser, run where the session works: one browser per session (`--session pi-<session>`), its JSON answer's
// data, or its error as a plugin error.
import { type Context, PluginError } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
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

	const answer = parsed(stdout);

	if (answer === undefined) {
		throw failure("no-answer", `agent-browser exited ${String(ran.value.exitCode)}: ${(stderr || stdout).trim()}`);
	}

	if (answer.success !== true) {
		throw failure("refused", `agent-browser: ${typeof answer.error === "string" ? answer.error : "failed"}`);
	}

	const { lifecycle: _lifecycle, ...data } = (answer.data ?? {}) as Record<string, unknown>;

	return data;
}

/** agent-browser's session of Pi session `session`. */
export function browserSession(session: string): string {
	return `pi-${session}`;
}

function parsed(stdout: string): { success?: unknown; data?: unknown; error?: unknown } | undefined {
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
