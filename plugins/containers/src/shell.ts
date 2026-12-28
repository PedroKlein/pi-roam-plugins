// Commands on a machine of Pi, as their output or as an error in words.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { MachineHost } from "@earendil-works/pi-roam/v1/server/environments";

const SECONDS = 120;

/** `argv` as a shell reads it back. */
export const quoted = (argv: readonly string[]): string =>
	argv.map((part) => `'${part.replaceAll("'", "'\\''")}'`).join(" ");

/** Runs `command` there and answers what it printed. */
export async function ran(
	{ env, home }: MachineHost,
	command: string | readonly string[],
	context: Context,
	{ cwd = home, seconds = SECONDS }: { readonly cwd?: string; readonly seconds?: number } = {},
): Promise<string> {
	const said = { stdout: "", stderr: "" };

	const done = await env.exec(
		command,
		{
			cwd,
			timeout: seconds,
			onOutput: (text, _context, { stream }) => {
				said[stream] += text;
			},
		},
		context,
	);

	if (!done.ok) {
		throw new Error(done.error.code === "timeout" ? `It took over ${String(seconds)} seconds` : done.error.message);
	}

	if (done.value.exitCode !== 0) {
		const lines = said.stderr.split("\n").filter((line) => line.trim() !== "");
		const told = lines.find((line) => /^(?:docker|error|fatal):/iu.test(line)) ?? lines.at(-1);

		throw new Error(told?.slice(0, 300) ?? `It ended with ${String(done.value.exitCode)}`);
	}

	return said.stdout.trim();
}

/** Gives `work` the path of a file of its own on `host`, gone afterwards. */
export async function withFile<T>(
	{ env }: MachineHost,
	work: (file: string) => Promise<T>,
	context: Context,
): Promise<T> {
	const made = await env.createTempDir("pi-containers-", context);

	if (!made.ok) {
		throw made.error;
	}

	try {
		return await work(`${made.value}/code.bundle`);
	} finally {
		await env.remove(made.value, { recursive: true, force: true }, context);
	}
}

/** Gives `work` the path on `to` of what is in `file` on `from`. */
export async function carried<T>(
	from: MachineHost,
	file: string,
	to: MachineHost,
	work: (file: string) => Promise<T>,
	context: Context,
): Promise<T> {
	if (from.env.id === to.env.id) {
		return work(file);
	}

	return withFile(
		to,
		async (own) => {
			const read = await from.env.readBinaryFile(file, context);

			if (!read.ok) {
				throw read.error;
			}

			const written = await to.env.writeFile(own, read.value, context);

			if (!written.ok) {
				throw written.error;
			}

			return work(own);
		},
		context,
	);
}
