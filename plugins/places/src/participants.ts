// Sessions that Participants start on a workstream's page. Roam makes a session only for an Editor, so the server makes
// it, and only in the sandbox of the place's session defaults: whoever writes to it reaches no more than that sandbox.
import {
	type Ctx,
	invalid,
	type PiRoamPrincipal,
	type SessionId,
	type Static,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import type { StartRules } from "../contract.ts";
import { placesPlugin } from "../plugin.ts";
import { localRepos } from "./machine.ts";
import { firstModel, livePlace } from "./roam.ts";
import { placedAt, sandboxesAt } from "./sandbox.ts";
import { folderAt, machineOf } from "./start-place.ts";
import { PlacesStore } from "./store.ts";

type Root = Ctx<PiRoamPrincipal>;

/** Who may start sessions at `place`, and in which sandbox Participants do; `asker` sees the names they may see. */
export async function startRules(
	place: WorkspaceId,
	asker: Ctx<PiRoamPrincipal>,
	root: Root,
): Promise<Static<typeof StartRules>> {
	const from = await letAt(place, root);
	const above = from !== undefined && from !== place;
	const usual = await usualSandbox(place, root);

	return {
		participants: from !== undefined,
		above,
		from: above ? ((await livePlace(from, asker))?.name ?? "") : "",
		sandbox: usual?.name ?? "",
	};
}

/** Starts a session for a Participant of the workstream `place`, in the first of `named` that its sandbox has. */
export async function startFor(place: WorkspaceId, named: readonly string[], root: Root): Promise<SessionId> {
	const store = await root.get(PlacesStore, {});
	const row = (await store.all({}, root)).find(({ workspace }) => workspace === place);

	if (row?.kind !== "workstream" || (await letAt(place, root)) === undefined) {
		throw invalid("args", "Only Editors can start sessions here.");
	}

	const usual = await usualSandbox(place, root);

	if (usual === undefined) {
		throw invalid("args", "Sessions here don't start in a sandbox, so only Editors can start them.");
	}

	const model = usual.model ?? (await firstModel(place, root));

	if (model === undefined) {
		throw invalid("args", "No model is set up here yet. Ask an Editor to add one.");
	}

	const wanted = named.filter((repo) => row.repos.includes(repo));
	const local = wanted.length === 0 ? [] : await localRepos().catch(() => []);
	const paths = wanted.flatMap((repo) => local.find(({ identity }) => identity === repo)?.path ?? []);
	const placed = await Promise.all(paths.map(async (path) => placedAt(place, usual.machine, path, root)));
	const path = paths.find((_, i) => placed[i] === true);

	const { workspace } = await makeWorkspace(
		await root.get(Things, {}),
		SessionWorkspace,
		{
			workspace: place,
			name: "New session",
			input: {
				nameFromFirstMessage: true,
				shared: true,
				model,
				// Named even when it is the usual one: without it Roam starts on This device once the sandbox is gone.
				location: path === undefined ? usual.location : folderAt(path, usual.machine),
			},
			by: { kind: "plugin", plugin: placesPlugin.name },
		},
		root,
	);

	return sessionOf(workspace);
}

/** The nearest place, from `place` up, whose Admin lets Participants start sessions. */
async function letAt(place: WorkspaceId, root: Root): Promise<string | undefined> {
	const open = await (await root.get(PlacesStore, {})).participantStarts({}, root);

	for (let at: string = place; at !== ""; at = (await livePlace(at, root))?.parent ?? "") {
		if (open.includes(at)) {
			return at;
		}
	}

	return undefined;
}

async function usualSandbox(place: WorkspaceId, root: Root) {
	const { location, model } = await nearestDefaults(place, root);

	if (location === null) {
		return undefined;
	}

	const sandbox = (await sandboxesAt(place, root)).find(({ machine }) => machine === machineOf(location));

	return sandbox === undefined ? undefined : { ...sandbox, location, model };
}
