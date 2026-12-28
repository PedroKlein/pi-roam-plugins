// What gives each run of a routine its container: made when the run begins, with the code in it, and emptied and removed
// when it ends.
import {
	BACKGROUND_CONTEXT,
	type Ctx,
	type FacetHost,
	forbidden,
	type PersonId,
	type PiRoamPrincipal,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import {
	makeThing,
	OneThing,
	piEnvDaemons,
	ServerRuntime,
	Things,
	thingIdFor,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import {
	MachineConnections,
	type MachineHost,
	type MachineKeep,
	machineAnswer,
	machineAvailable,
	reachMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { Container, Containers, Making } from "../contract.ts";
import { containersPlugin } from "../plugin.ts";
import { Boxes } from "./boxes.ts";
import { bringBack, bringIn } from "./code.ts";
import { DAEMON } from "./connection.ts";
import { deviceOf } from "./device.ts";
import { commandsOf, programOf } from "./engines.ts";
import { quoted, ran } from "./shell.ts";

type ServerCtx = Ctx<PiRoamPrincipal>;

/** An image can be large. */
const START_SECONDS = 1200;

/** What a pod says when it will never run. */
const STUCK = /ErrImage|ImagePull|InvalidImage|CreateContainer|CrashLoop/u;

/** Moved into place, since a program that runs can't be written. */
const PUT = `cat > ${DAEMON}.new && chmod 755 ${DAEMON}.new && mv ${DAEMON}.new ${DAEMON}`;

const MakingValue = containersPlugin.thingValue(Containers, "making", {
	version: 1,
	schema: Making,
	empty: { image: "none", engine: { kind: "docker" } },
});

interface Whose {
	readonly run: string;
	readonly routine: WorkspaceId;
	readonly person: PersonId;
}

/** Serves what makes the containers. */
export function serveContainers(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, Containers, {
		values: [MakingValue],
		making: async ({ thing, input }, ctx) => {
			await MakingValue.start(thing, input, ctx);
		},
		implement: ({ thing, caller, self }) => {
			const making = MakingValue.at(self, thing);
			const runtime = self.registry(ServerRuntime);
			const machines = self.registry(MachineConnections);

			const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, given: ServerCtx): Promise<T> => {
				if (caller.kind !== "server") {
					throw forbidden("Only the routine's own clock does this.");
				}

				return runtime.value.host.root(work, given);
			};

			return {
				label: () => self.derive([making.value], ([{ image }]) => image),
				making: () => making.value,
				setMaking: async (next, ctx) => making.update(() => next, ctx),
				open: async ({ name, at, ...whose }, given) =>
					asServer(async (ctx) => opened(making.value.value, whose, name, at, machines.value, ctx), given),
				close: async (whose, given) => asServer(async (ctx) => closed(whose, machines.value, ctx), given),
			};
		},
	});
}

interface Start {
	readonly since: number;
	error?: Error;
}

/** The containers that are being made. A restart of Pi forgets them, and they are made again. */
const starting = new Map<string, Start>();

async function opened(
	{ image, engine }: Making,
	whose: Whose,
	name: string,
	at: Location | null,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<{ at: Location; branch: string } | null> {
	const { run, routine, person } = whose;
	const things = await ctx.get(Things, {});
	const { location } = await nearestDefaults(routine, ctx);
	const place = at ?? (location?.kind === "folder" ? location.location : undefined);
	const id = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as Location["machine"];
	const device = await usedBy(id, whose, keep, ctx);
	const code = place === undefined ? undefined : await usedBy(place.machine, whose, keep, ctx);
	const program = await ran(device, `command -v ${programOf(engine)}`, ctx).catch(() => "");

	if (program === "") {
		throw new Error(`There is no ${programOf(engine)} on this device`);
	}

	const box = `pi-${run.slice(-12)}`;
	const commands = commandsOf(engine, program, image, box);
	const { inside, remove } = commands;
	const branch = `${plain(name)}-${run.slice(-8)}`;
	const stands = await ran(device, commands.runs, ctx).catch(() => "");

	if (stands !== "true") {
		const known = starting.get(box);

		if (known === undefined) {
			const from = place ?? { machine: id, folder: device.home };
			const input = { name: box, inside: [...inside], remove: [...remove], from, branch };
			const by = { kind: "person", person } as const;
			await makeThing(things, Container, { workspace: routine, name: box, key: run, input, by }, ctx);
			start(box, commands, device);

			return null;
		}

		if (known.error === undefined && !STUCK.test(stands) && Date.now() < known.since + START_SECONDS * 1000) {
			return null;
		}

		starting.delete(box);
		throw known.error ?? new Error(`The container didn't start: ${stands || "it took too long"}`);
	}

	starting.delete(box);

	await ran(
		device,
		`${quoted([...inside, "sh", "-c", PUT])} < ${quoted([await daemonFor(device, inside, ctx)])}`,
		ctx,
	);

	const source = code === undefined || place === undefined ? undefined : { host: code, folder: place.folder };
	const brought = await bringIn({ device, inside }, source, branch, ctx);
	const machine = thingIdFor(await things.pi({}, ctx), Container, run);

	return { at: { machine, folder: brought.folder } as unknown as Location, branch: brought.branch };
}

/** Makes it, in its own time. What an earlier try left goes first. */
function start(box: string, { start: make, remove }: ReturnType<typeof commandsOf>, device: MachineHost): void {
	const mine: Start = { since: Date.now() };
	starting.set(box, mine);

	void ran(device, remove, BACKGROUND_CONTEXT)
		.catch(() => "")
		.then(async () => ran(device, make, BACKGROUND_CONTEXT, { seconds: START_SECONDS }))
		.catch((error: unknown) => {
			mine.error = error instanceof Error ? error : new Error(String(error));
		});
}

async function closed(whose: Whose, keep: MachineKeep, ctx: ServerCtx): Promise<{ branch: string }> {
	const things = await ctx.get(Things, {});
	const container = thingIdFor(await things.pi({}, ctx), Container, whose.run);
	const box = await (await ctx.get(Boxes, {})).all.get(container, ctx);

	if (box === undefined || box.inside.length === 0) {
		return { branch: "" };
	}

	const device = await deviceOf(keep, ctx);

	const alive = await ran(device, [...box.inside, "true"], ctx).then(
		() => true,
		() => false,
	);

	const host = alive ? await usedBy(box.from.machine, whose, keep, ctx) : undefined;
	const { folder } = box.from;

	const some =
		host !== undefined && (await bringBack({ device, inside: box.inside }, { host, folder }, box.branch, ctx));

	await ran(device, box.remove, ctx);

	await withTicks(await ctx.get(Workspace, { workspace: whose.routine }), "move")?.removeThing(
		{ thing: container },
		ctx,
	);

	return { branch: some ? box.branch : "" };
}

/** The machine, which the person the run works as has to be allowed on. */
async function usedBy(
	machine: Location["machine"],
	{ routine: workspace, person }: Whose,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<MachineHost> {
	const things = await ctx.get(Things, {});
	const caller = { kind: "person", person } as const;

	if (!machineAvailable(caller, await machineAnswer(things, workspace, machine, caller, ctx))) {
		throw new Error("The person it runs as may not use the machine");
	}

	const host = await reachMachine(things, keep, workspace, machine, ctx);

	if (host === undefined) {
		throw new Error("The machine can't be reached");
	}

	return host;
}

const ARCHS: Readonly<Record<string, "arm64" | "x64" | undefined>> = {
	"Linux x86_64": "x64",
	"Linux aarch64": "arm64",
	"Linux arm64": "arm64",
};

/** Pi's own program for the system in the container. */
async function daemonFor(device: MachineHost, inside: readonly string[], ctx: ServerCtx): Promise<string> {
	const system = await ran(device, [...inside, "uname", "-sm"], ctx);
	const arch = ARCHS[system];
	const daemon = arch === undefined ? undefined : piEnvDaemons().for({ platform: "linux", arch });

	if (daemon === undefined) {
		throw new Error(`Pi can't work in a container with ${system}`);
	}

	return daemon;
}

const plain = (name: string): string =>
	name
		.normalize("NFKD")
		.toLowerCase()
		.replace(/\p{M}+/gu, "")
		.replace(/[^a-z0-9]+/gu, "-")
		.slice(0, 30)
		.replace(/^-+|-+$/gu, "") || "routine";
