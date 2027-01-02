// Runs another program and keeps what it says.
import { type ExecFileException, execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export interface Ran {
	readonly code: number;
	readonly output: string;
}

const OUTPUT_MAX = 64 * 1024 * 1024;

export async function run(
	command: string,
	args: readonly string[],
	{
		cwd,
		env = {},
		timeout = 120_000,
		input,
	}: { cwd?: string; env?: NodeJS.ProcessEnv; timeout?: number; input?: string } = {},
): Promise<Ran> {
	return new Promise((done) => {
		const child = execFile(
			command,
			args,
			{ cwd, env: { ...process.env, ...env }, timeout, maxBuffer: OUTPUT_MAX },
			(error: ExecFileException | null, stdout, stderr) => {
				const code = typeof error?.code === "number" ? error.code : 1;
				done({ code: error === null ? 0 : code, output: stdout + stderr });
			},
		);

		// A program that doesn't read may be gone by now.
		child.stdin?.on("error", () => undefined);
		child.stdin?.end(input ?? "");
	});
}

/** Checks a plugin's types with the TypeScript of its repo; undefined when it has none. */
export async function checkTypes(folder: string, root: string): Promise<Ran | undefined> {
	const tsc = join(root, "node_modules", ".bin", "tsc");

	return existsSync(tsc) && existsSync(join(folder, "tsconfig.json"))
		? run(tsc, ["--noEmit", "-p", folder], { cwd: root })
		: undefined;
}
