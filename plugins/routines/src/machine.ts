// Commands of a routine on the machine its runs work on, as the person it runs as.

import { callerKeyOf, type PersonId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	type MachineKeep,
	machineAnswer,
	machineAvailable,
	reachMachine,
} from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import type { Values } from "../contract.ts";
import type { ServerCtx } from "./people.ts";

/** A machine of the Sandboxes plugin: each session gets a container of its own, and nothing else can work there. */
const SANDBOX = "pedroklein.sandboxes.sandbox";

/** Enough of the output to tell it from the last, whatever it prints. */
const KEPT = 1_000_000;

interface Where {
	readonly workspace: WorkspaceId;
	readonly person: PersonId;
	/** Without: where a new session there works. */
	readonly at?: Location | null | undefined;
	/** On This device when that is a sandbox, whose folders are This device's. */
	readonly outside?: boolean;
}

export interface Order extends Where {
	readonly command: string;
	/** Each is a variable of the command, so that no value is ever read as a part of it. */
	readonly values: Values;
	/** What started the run, as `$ROUTINE_TEXT`. */
	readonly text?: string;
	/** Without: until its context is aborted. */
	readonly seconds?: number;
}

interface Said {
	readonly stdout: string;
	readonly stderr: string;
	/** What it reported first. */
	readonly problem: string;
	readonly exitCode: number;
}

/** A machine and the folder on it that work goes to. */
export interface Reached {
	readonly host: NonNullable<Awaited<ReturnType<typeof reachMachine>>>;
	readonly machine: Location["machine"];
	readonly folder: string;
}

/** Runs a command where a run's session would work, and answers what it printed. */
export async function ranBy(
	{ command, values, text = "", seconds, ...where }: Order,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<Said> {
	const { host, folder } = await reached(where, keep, ctx);
	const said = { stdout: "", stderr: "" };

	const ran = await host.env.exec(
		command,
		{
			cwd: folder,
			env: { ...Object.fromEntries(values.map(({ key, value }) => [key, value])), ROUTINE_TEXT: text },
			...(seconds === undefined ? {} : { timeout: seconds }),
			onOutput: (output, _context, { stream }) => {
				said[stream] = (said[stream] + output).slice(0, KEPT);
			},
		},
		ctx,
	);

	if (!ran.ok) {
		throw new Error(ran.error.code === "timeout" ? `It took over ${String(seconds)} seconds` : ran.error.message);
	}

	const stderr = said.stderr.trim();
	const problem = stderr.split("\n", 1)[0]?.slice(0, 200) ?? "";

	return { stdout: said.stdout.trim(), stderr, problem, exitCode: ran.value.exitCode };
}

/** The machine and the folder that `at` or the defaults of `workspace` name. */
async function placeOf({ workspace, at }: Pick<Where, "workspace" | "at">, ctx: ServerCtx) {
	const { location } = await nearestDefaults(workspace, ctx);
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	const folder = at ?? (location?.kind === "folder" ? location.location : undefined);
	const machine = folder?.machine ?? (location?.kind === "scratch" ? location.machine : device);
	const things = await ctx.get(Things, {});
	const callerKey = callerKeyOf({ kind: "server" });
	const answer = await things.answerOf({ workspace, thing: machine, callerKey }, ctx);

	return { device, machine, folder: folder?.folder, sandbox: answer?.kind === SANDBOX };
}

/** Whether runs work in a sandbox, where only the sessions of agents can. */
export const inSandbox = async (where: Pick<Where, "workspace" | "at">, ctx: ServerCtx): Promise<boolean> =>
	(await placeOf(where, ctx)).sandbox;

/** Reaches the machine for `person`, who has to be allowed on it. */
export async function reached(
	{ workspace, person, at, outside = false }: Where,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<Reached> {
	const { device, folder, sandbox, ...place } = await placeOf({ workspace, at }, ctx);

	if (sandbox && !outside) {
		throw new Error("In a sandbox only an agent can work, not a command");
	}

	const machine = sandbox ? device : place.machine;
	const things = await ctx.get(Things, {});
	const caller = { kind: "person", person } as const;

	if (!machineAvailable(caller, await machineAnswer(things, workspace, machine, caller, ctx))) {
		throw new Error("The person it runs as may not use the machine");
	}

	const host = await reachMachine(things, keep, workspace, machine, ctx);

	if (host === undefined) {
		throw new Error("The machine can't be reached");
	}

	return { host, machine: machine as Location["machine"], folder: folder ?? host.home };
}

/** That a command ended with `exitCode`, in words. */
export const endedWith = ({ exitCode, problem }: Said): string =>
	problem === "" ? `It ended with code ${String(exitCode)}` : problem;
