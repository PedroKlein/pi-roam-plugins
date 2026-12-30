// Commands on the machine Pi works on, a sandbox or another computer too.
import type { Context } from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

const SECONDS = 20;

/** Runs `command` in `cwd` and answers what it wrote; `undefined` when it failed. */
export async function outputOf(
	env: ExecutionEnv,
	command: readonly string[],
	cwd: string,
	context: Context,
): Promise<string | undefined> {
	let out = "";

	const ran = await env.exec(
		command,
		{
			cwd,
			env: { GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" },
			timeout: SECONDS,
			onOutput: (text, _context, { stream }) => {
				if (stream === "stdout") {
					out += text;
				}
			},
		},
		context,
	);

	return ran.ok && ran.value.exitCode === 0 ? out : undefined;
}

/** Runs `script` in the person's login shell, which knows their PATH, and answers what it wrote after `MARK`. */
export async function loginOutput(
	env: ExecutionEnv,
	script: string,
	cwd: string,
	context: Context,
): Promise<string | undefined> {
	const marked = `echo ${MARK}; ${script}`;

	const out = await outputOf(
		env,
		["sh", "-c", `[ -n "$SHELL" ] && exec "$SHELL" -lic "$1"; exec sh -lic "$1"`, "sh", marked],
		cwd,
		context,
	);

	return out?.slice(out.lastIndexOf(MARK) + MARK.length);
}

/** What a login shell prints before it is no answer. */
const MARK = "__terminal__";

export function quote(text: string): string {
	return `'${text.replaceAll("'", "'\\''")}'`;
}
