// The containers of this Pi, on this device or a runner's computer. This file alone knows Docker.
import { createHash } from "node:crypto";
import { chmod, copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { piEnvDaemons } from "@earendil-works/pi-roam/v1/server";
import type { Making } from "../contract.ts";
import type { Engine } from "./engine.ts";
import { type RunOptions, run } from "./program.ts";

/** Where a box's code is, on every box. */
export const WORK = "/work";

const HOME = "/root";
const PI_ENV = "/opt/pi-env";
const PI = "pi-sandboxes.pi";
const SESSION = "pi-sandboxes.session";
const NETWORK = "pi-sandboxes";
const PIDS_MAX = 4096;
/** Getting an image, or a setup script. */
const SLOW_SECONDS = 3600;
const BEGIN_SECONDS = 600;
const SETUP_LINES = 8;

const ARCHS: Readonly<Record<string, "arm64" | "x64" | undefined>> = { amd64: "x64", arm64: "arm64" };

/** One session's container and its two volumes. */
export interface Name {
	readonly engine: Engine;
	readonly pi: string;
	readonly session: string;
}

const nameOf = ({ pi, session }: Pick<Name, "pi" | "session">): string => `pi-sandbox-${pi.slice(-8)}-${session}`;

const NOT_INSTALLED = /env: .*docker.*no such file|spawn docker ENOENT/iu;

const NOT_RUNNING =
	/cannot connect to the docker daemon|failed to connect to the docker api|docker daemon is not running/iu;

async function docker(engine: Engine, args: readonly string[], options?: RunOptions): Promise<string> {
	const where = engine.runner === "" ? "this device" : engine.runner;

	try {
		return await engine.run(args, options);
	} catch (error) {
		const said = error instanceof Error ? error.message : String(error);

		if (NOT_INSTALLED.test(said)) {
			throw new Error(`Docker isn't installed on ${where}`, { cause: error });
		}

		throw NOT_RUNNING.test(said) ? new Error(`Docker isn't running on ${where}. Start it and try again`) : error;
	}
}

/** `undefined` for what isn't there. */
async function found(engine: Engine, args: readonly string[]): Promise<string | undefined> {
	try {
		return await docker(engine, args);
	} catch (error) {
		// Not any "no such": a missing Docker socket is "no such file or directory".
		if (
			error instanceof Error &&
			/no such (?:container|image|network|object)|network \S+ not found/iu.test(error.message)
		) {
			return undefined;
		}

		throw error;
	}
}

const preparing = new Map<string, Promise<unknown>>();

/** The image a box starts from: the one named, with Pi's own program in it, after its setup script. Made once. */
export async function imageFor(engine: Engine, { image, setup }: Pick<Making, "image" | "setup">): Promise<string> {
	const inspect = ["image", "inspect", "--format", "{{.Id}} {{.Architecture}}", image];

	if ((await found(engine, inspect)) === undefined) {
		await docker(engine, ["pull", "--quiet", image], { seconds: SLOW_SECONDS }).catch((error: unknown) => {
			throw new Error(`${image} can't be had: ${error instanceof Error ? error.message : String(error)}`);
		});
	}

	const [id = "", arch = ""] = (await docker(engine, inspect)).split(" ");
	const known = ARCHS[arch];
	const daemon = known === undefined ? undefined : piEnvDaemons().for({ platform: "linux", arch: known });

	if (daemon === undefined) {
		throw new Error(`Pi can't work in a container for ${arch}`);
	}

	const program = createHash("sha256")
		.update(await readFile(daemon))
		.digest("hex");

	const tag = `pi-sandbox:${createHash("sha256")
		.update(JSON.stringify([id, program, setup]))
		.digest("hex")
		.slice(0, 24)}`;

	if ((await found(engine, ["image", "inspect", "--format", "{{.Id}}", tag])) === undefined) {
		const key = `${engine.runner} ${tag}`;

		const making =
			preparing.get(key) ?? build(engine, tag, image, setup, daemon).finally(() => preparing.delete(key));

		preparing.set(key, making);
		await making;
	}

	return tag;
}

async function build(engine: Engine, tag: string, image: string, setup: string, daemon: string): Promise<void> {
	const folder = await mkdtemp(join(tmpdir(), "pi-sandbox-"));

	try {
		await copyFile(daemon, join(folder, "pi-env"));
		await chmod(join(folder, "pi-env"), 0o755);
		await writeFile(join(folder, "setup.sh"), setup);

		await writeFile(
			join(folder, "Dockerfile"),
			[
				`FROM ${image}`,
				"USER root",
				`COPY pi-env ${PI_ENV}`,
				"COPY setup.sh /tmp/pi-setup.sh",
				`RUN ["/bin/sh", "-c", "command -v git > /dev/null || { echo 'The image has no git' >&2; exit 1; }"]`,
				`RUN ["/bin/sh", "-e", "/tmp/pi-setup.sh"]`,
				"",
			].join("\n"),
		);

		// Docker can be on another computer, which sees no folder of this one. It can't read the headers that the tar of
		// macOS adds in its usual format.
		const parts = { file: join(folder, "parts.tar") };
		const pack = ["tar", "--format", "ustar", "-cf", parts.file, "-C", folder, "Dockerfile", "pi-env", "setup.sh"];
		await run(pack, { env: { COPYFILE_DISABLE: "1" } });

		await docker(engine, ["build", "--tag", tag, "-"], { input: parts, seconds: SLOW_SECONDS }).catch(
			(error: unknown) => {
				throw new Error(setupWords(error instanceof Error ? error.message : String(error)));
			},
		);
	} finally {
		await rm(folder, { recursive: true, force: true });
	}
}

/** What the failed step printed ("#8 0.31 no such tool"), without the rest of what Docker says about it. */
function setupWords(said: string): string {
	const printed = [...said.matchAll(/^#\d+ \d+\.\d+ (.+)$/gmu)].map(([, line = ""]) => line);

	return printed.length === 0 ? said : `The setup failed: ${printed.slice(-SETUP_LINES).join("\n")}`;
}

/** Runs a new container on the session's files, which are empty the first time. */
export async function start(name: Name, making: Making, variables: Readonly<Record<string, string>>): Promise<void> {
	const image = await imageFor(name.engine, making);
	const container = nameOf(name);
	await stop(name);
	await network(name.engine);

	for (const { volume } of volumesOf(name)) {
		await docker(name.engine, ["volume", "create", "--label", `${PI}=${name.pi}`, volume]);
	}

	await docker(name.engine, [
		...["run", "--detach", "--init", "--name", container, "--user", "0", "--hostname", "sandbox"],
		...["--label", `${PI}=${name.pi}`, "--label", `${SESSION}=${name.session}`],
		// Without raw packets no container can pose as another one on their network.
		...["--network", NETWORK, "--cap-drop", "NET_RAW", "--security-opt", "no-new-privileges"],
		...["--pids-limit", String(PIDS_MAX), "--cpus", String(making.cpus)],
		...["--memory", `${String(Math.round(making.memoryGb * 1024))}m`],
		...mountsOf(name),
		...Object.entries(variables).flatMap(([key, value]) => ["--env", `${key}=${value}`]),
		...["--workdir", WORK, "--entrypoint", "sleep", image, "infinity"],
	]);
}

const BEGIN = `
cd "$1"
if ! sh -e -c "$2" > /tmp/pi-start.log 2>&1 < /dev/null; then tail -n ${String(SETUP_LINES)} /tmp/pi-start.log >&2; exit 1; fi
`;

/** Runs the start script of a new container in `folder`. What it leaves running stays. */
export async function begin(name: Name, making: Making, folder: string): Promise<void> {
	if (making.start.trim() === "") {
		return;
	}

	await script(name, making, BEGIN, [folder, making.start], { seconds: BEGIN_SECONDS }).catch((error: unknown) => {
		throw new Error(`The start script failed: ${error instanceof Error ? error.message : String(error)}`);
	});
}

export async function isRunning(name: Name): Promise<boolean> {
	return (
		(await found(name.engine, ["container", "inspect", "--format", "{{.State.Running}}", nameOf(name)])) === "true"
	);
}

/** Throws the container away; its files stay. */
export async function stop(name: Name): Promise<void> {
	// `--volumes` are only those without a name, which an image can ask for.
	await docker(name.engine, ["rm", "--force", "--volumes", nameOf(name)]);
}

export async function removeFiles(name: Name): Promise<void> {
	await stop(name);
	await docker(name.engine, ["volume", "rm", "--force", ...volumesOf(name).map(({ volume }) => volume)]);
}

export const versionOf = async (engine: Engine): Promise<string> =>
	docker(engine, ["version", "--format", "{{.Server.Version}}"]);

/** The sessions of this Pi whose containers run. */
export async function running(engine: Engine, pi: string): Promise<readonly string[]> {
	const label = ["--filter", `label=${PI}=${pi}`, "--filter", `label=${SESSION}`];
	const said = await docker(engine, ["ps", ...label, "--format", `{{.Label "${SESSION}"}}`]);

	return said === "" ? [] : said.split("\n");
}

/** Whether something runs in a terminal of the box: `pi-env` starts each one below a process `pi-env hold`. */
export async function hasTerminal(name: Name): Promise<boolean> {
	const rows = (await docker(name.engine, ["top", nameOf(name), "-eo", "pid,ppid,args"]))
		.split("\n")
		.map((line) => line.trim().split(/\s+/u));

	const holders = new Set(
		rows.flatMap(([pid, , program, mode]) => (program === PI_ENV && mode === "hold" ? [pid] : [])),
	);

	return rows.some(([, parent]) => holders.has(parent));
}

/** What has `docker` run Pi's own program in the box. */
export const insideOf = (name: Name): readonly string[] => [
	...["exec", "--interactive", "--user", "0", nameOf(name), PI_ENV],
];

/** The one that runs it on the box's files alone, without a network, so that people see them while it is stopped. */
export async function besideOf(name: Name, making: Making): Promise<readonly string[]> {
	return [...besideArgs(name, PI_ENV), await imageFor(name.engine, making)];
}

/** Runs a shell script in `folder` of a running box. */
export async function shellIn(
	name: Name,
	folder: string,
	text: string,
	args: readonly string[],
	options?: RunOptions,
): Promise<string> {
	const command = ["exec", "--interactive", "--user", "0", "--workdir", folder, nameOf(name), "/bin/sh"];

	return docker(name.engine, [...command, "-ec", text, "sh", ...args], options);
}

/** Runs a shell script on the box's files, also while it is stopped. */
export async function script(
	name: Name,
	making: Making,
	text: string,
	args: readonly string[],
	options?: RunOptions,
): Promise<string> {
	const command = (await isRunning(name))
		? ["exec", "--interactive", "--user", "0", nameOf(name), "/bin/sh"]
		: [...besideArgs(name, "/bin/sh"), await imageFor(name.engine, making)];

	return docker(name.engine, [...command, "-ec", text, "sh", ...args], options);
}

const besideArgs = (name: Name, entrypoint: string): readonly string[] => [
	...["run", "--rm", "--interactive", "--network", "none", "--user", "0", "--label", `${PI}=${name.pi}`],
	...["--security-opt", "no-new-privileges", ...mountsOf(name), "--workdir", WORK, "--entrypoint", entrypoint],
];

const volumesOf = (name: Name): readonly { readonly volume: string; readonly at: string }[] => [
	{ volume: `${nameOf(name)}-work`, at: WORK },
	{ volume: `${nameOf(name)}-home`, at: HOME },
];

const mountsOf = (name: Name): readonly string[] =>
	volumesOf(name).flatMap(({ volume, at }) => ["--mount", `type=volume,src=${volume},dst=${at}`]);

async function network(engine: Engine): Promise<void> {
	const inspect = ["network", "inspect", "--format", "{{.Id}}", NETWORK];

	if ((await found(engine, inspect)) !== undefined) {
		return;
	}

	try {
		await docker(engine, ["network", "create", "--opt", "com.docker.network.bridge.enable_icc=false", NETWORK]);
	} catch (error) {
		// Two sessions can start at once, and Docker lets only one of them make it.
		if ((await found(engine, inspect)) === undefined) {
			throw error;
		}
	}
}
