import type { KindName } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import type { LocationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { type LocalRepo, reposNamed } from "./start-repo.ts";

/** The Sandboxes plugin's machine. Its folders are This device's, and a session there works on a copy. */
export const SANDBOX = "pedroklein.sandboxes.sandbox" as KindName;

/** A machine that has the folders of This device: itself, or a sandbox, where a session works on a copy. */
export interface StartMachine {
	readonly machine: MachineId;
	/** A sandbox's name; none for This device. */
	readonly sandbox?: string;
}

/** Where the person said the session starts: a repo of the workstream, or any folder. */
export type Pick = { readonly repo: string } | { readonly folder: LocationChoice };

interface Asked {
	readonly text: string;
	readonly repos: readonly string[];
	readonly local: readonly LocalRepo[];
	readonly machines: readonly StartMachine[];
	/** The location of the place's session defaults; `null` is a scratch folder on This device. */
	readonly usual: LocationChoice | null;
	readonly pick: Pick | undefined;
	/** The machine the person chose. */
	readonly on: MachineId | undefined;
}

interface StartPlace {
	/** The repos on this device that the message names. */
	readonly named: readonly string[];
	readonly usualRepo: string | undefined;
	readonly usualMachine: MachineId | undefined;
	readonly repo: string | undefined;
	/** `usual` itself where nothing differs from it, and for a repo that has yet to be cloned. */
	readonly location: LocationChoice | null;
	/** One of the machines; none for a folder of another one. */
	readonly runsOn: StartMachine | undefined;
}

/** Where a session with this message starts. */
export function startPlace({ text, repos, local, machines, usual, pick, on }: Asked): StartPlace {
	const pathOf = (repo: string | undefined): string | undefined => local.find((l) => l.identity === repo)?.path;

	const known = (choice: LocationChoice | null): StartMachine | undefined =>
		machines.find((m) => (choice === null ? m.sandbox === undefined : m.machine === machineOf(choice)));

	const usualRepo =
		usual?.kind === "folder" && known(usual) !== undefined
			? repos.find((r) => pathOf(r) === usual.location.folder)
			: undefined;

	const named = reposNamed(
		text,
		repos.filter((repo) => pathOf(repo) !== undefined),
	);

	const folder = pick !== undefined && "folder" in pick ? pick.folder : undefined;
	const picked = pick !== undefined && "repo" in pick ? pick.repo : undefined;
	const repo = folder === undefined ? (picked ?? named[0] ?? usualRepo) : undefined;
	const usualMachine = known(usual)?.machine;
	const facts = { named, usualRepo, usualMachine, repo };

	const path = pathOf(repo);
	const other = folder ?? usual;
	const chosen = machines.find(({ machine }) => machine === on);

	if (repo !== usualRepo && repo !== undefined) {
		const runsOn = chosen ?? known(usual) ?? machines[0];
		const location = runsOn === undefined || path === undefined ? usual : folderAt(path, runsOn.machine);

		return { ...facts, runsOn, location };
	}

	if (other !== null && known(other) === undefined) {
		return { ...facts, runsOn: undefined, location: other };
	}

	const runsOn = chosen ?? known(other) ?? machines[0];

	if (runsOn === undefined || runsOn === known(other)) {
		return { ...facts, runsOn, location: other };
	}

	return {
		...facts,
		runsOn,
		location:
			other?.kind === "folder"
				? folderAt(other.location.folder, runsOn.machine)
				: { kind: "scratch", machine: runsOn.machine },
	};
}

export const machineOf = (choice: LocationChoice): MachineId =>
	choice.kind === "folder" ? choice.location.machine : choice.machine;

export const folderAt = (folder: string, machine: MachineId): LocationChoice =>
	({ kind: "folder", location: { machine, folder } }) as LocationChoice;
