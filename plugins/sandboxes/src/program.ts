// Programs of this device, run with the PATH and the Docker address of the person's login shell: an app started from the
// Dock has neither.
import { execFile, spawn } from "node:child_process";
import { open } from "node:fs/promises";

const MARK = "pi-sandboxes:";
const SHELL_SECONDS = 20;
export const SAID_MAX = 16 * 1024 * 1024;

export interface RunOptions {
	readonly cwd?: string;
	readonly env?: Readonly<Record<string, string>>;
	/** What it reads: a text, or a file. */
	readonly input?: string | { readonly file: string };
	/** Where its output goes instead of the answer. */
	readonly output?: { readonly file: string };
	readonly seconds?: number;
}

let known: Promise<readonly string[]> | undefined;

/** What to start a command with for it to find what the person's shell finds. */
export async function shellEnv(): Promise<readonly string[]> {
	known ??= new Promise((resolve) => {
		const print = `printf '\\n${MARK}PATH=%s\\n${MARK}DOCKER_HOST=%s\\n' "$PATH" "$DOCKER_HOST"`;

		execFile(process.env["SHELL"] ?? "/bin/sh", ["-lic", print], { timeout: SHELL_SECONDS * 1000 }, (_error, out) => {
			const said = out.split("\n").flatMap((line) => (line.startsWith(MARK) ? [line.slice(MARK.length)] : []));
			resolve(["/usr/bin/env", ...said.filter((line) => !line.endsWith("="))]);
		});
	});

	return known;
}

/** Runs `argv` and answers its trimmed output; rejects with what it said when it fails. */
export async function run(
	argv: readonly string[],
	{ cwd, env = {}, input = "", output, seconds = 120 }: RunOptions = {},
): Promise<string> {
	const [program = "", ...args] = [...(await shellEnv()), ...argv];
	const from = typeof input === "string" ? undefined : await open(input.file, "r");
	const to = output === undefined ? undefined : await open(output.file, "w");

	try {
		return await new Promise<string>((resolve, reject) => {
			const child = spawn(program, args, {
				cwd,
				env: { ...process.env, ...env },
				stdio: [from?.fd ?? "pipe", to?.fd ?? "pipe", "pipe"],
				timeout: seconds * 1000,
			});

			let said = "";
			let error = "";

			child.stdout?.setEncoding("utf8").on("data", (text: string) => {
				said = (said + text).slice(-SAID_MAX);
			});

			child.stderr?.setEncoding("utf8").on("data", (text: string) => {
				error = (error + text).slice(-SAID_MAX);
			});

			child.on("error", reject);

			child.on("close", (code, signal) => {
				if (code === 0) {
					resolve(said.trim());

					return;
				}

				reject(new Error(signal === null ? told(`${said}\n${error}`) : `It took over ${String(seconds)} seconds`));
			});

			// A program that ends before it read everything says why in its own failure.
			child.stdin?.on("error", () => undefined);
			child.stdin?.end(typeof input === "string" ? input : undefined);
		});
	} finally {
		await from?.close();
		await to?.close();
	}
}

/** The end of what a program said, for a person: a build's last lines tell more than its first. */
export const told = (said: string): string => said.trim().slice(-4000) || "It failed and didn't say why";
