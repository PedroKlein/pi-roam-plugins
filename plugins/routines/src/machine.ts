// Commands of a routine on the machine its runs work on, as the person it runs as.
import type { PersonId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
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

/** Enough of the output to tell it from the last, whatever it prints. */
const KEPT = 1_000_000;

interface Order {
	readonly command: string;
	readonly workspace: WorkspaceId;
	readonly person: PersonId;
	/** Each is a variable of the command, so that no value is ever read as a part of it. */
	readonly values: Values;
	/** What started the run, as `$ROUTINE_TEXT`. */
	readonly text?: string;
	/** Without: until its context is aborted. */
	readonly seconds?: number;
}

interface Said {
	readonly stdout: string;
	/** What it reported first. */
	readonly problem: string;
	readonly exitCode: number;
}

/** Runs a command where a run's session would work, and answers what it printed. */
export async function ranBy(
	{ command, workspace, person, values, text = "", seconds }: Order,
	keep: MachineKeep,
	ctx: ServerCtx,
): Promise<Said> {
	const { location } = await nearestDefaults(workspace, ctx);
	const device = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
	const folder = location?.kind === "folder" ? location.location : undefined;
	const machine = folder?.machine ?? (location?.kind === "scratch" ? location.machine : device);
	const things = await ctx.get(Things, {});
	const caller = { kind: "person", person } as const;

	if (!machineAvailable(caller, await machineAnswer(things, workspace, machine, caller, ctx))) {
		throw new Error("The person it runs as may not use the machine");
	}

	const host = await reachMachine(things, keep, workspace, machine, ctx);

	if (host === undefined) {
		throw new Error("The machine can't be reached");
	}

	const said = { stdout: "", stderr: "" };

	const ran = await host.env.exec(
		command,
		{
			cwd: folder?.folder ?? host.home,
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

	const problem = said.stderr.trim().split("\n", 1)[0]?.slice(0, 200) ?? "";

	return { stdout: said.stdout.trim(), problem, exitCode: ran.value.exitCode };
}

/** That a command ended with `exitCode`, in words. */
export const endedWith = ({ exitCode, problem }: Said): string =>
	problem === "" ? `It ended with code ${String(exitCode)}` : problem;
