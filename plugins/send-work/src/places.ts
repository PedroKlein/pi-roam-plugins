// Where a person may send work: the places they may start sessions in, with what their plugins say of them, and the
// sessions open there.
import { type Context, type PersonId, PI_WORKSPACE, RolePlaces, sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Option, Temporary } from "../contract.ts";
import type { Place } from "./finding.ts";
import { asPerson, type ServerHost } from "./people.ts";
import { PlaceNotes } from "./place-notes.ts";

const SESSIONS_MAX = 40;

/** Without Places nobody serves the notes, and a request would wait for them. */
const PLACES_ANSWERS_IN = { readyTimeout: 500 };

export interface KnownPlace extends Place {
	/** Its repos' folders on This device. */
	readonly folders: ReadonlyMap<string, string>;
}

export async function placesOf(person: PersonId, host: ServerHost, context: Context): Promise<readonly KnownPlace[]> {
	const [rows, notes] = await Promise.all([
		rolePlaces(host, person, { kind: "", containers: true, makes: SessionWorkspace.name }, context),
		host.root(async (ctx) => {
			const places = await ctx.get(PlaceNotes, {}, PLACES_ANSWERS_IN).catch(() => undefined);

			return places === undefined ? [] : places.all({}, ctx);
		}, context),
	]);

	const known = new Map(notes.map((note) => [note.workspace, note]));

	return rows
		.filter(({ kind, path }) => kind !== Temporary.name && path.length > 1)
		.map(({ workspace, name, path }) => {
			const { about = "", repos = [] } = known.get(workspace) ?? {};

			return {
				workspace,
				name,
				path: namesOf(path.slice(0, -1)),
				about,
				repos: repos.map(({ identity }) => identity),
				folders: new Map(repos.flatMap(({ identity, path: at }) => (at === "" ? [] : [[identity, at]]))),
			};
		})
		.toSorted((a, b) => `${a.path} / ${a.name}`.localeCompare(`${b.path} / ${b.name}`));
}

/** The sessions the person can go on in, the last used first. */
export async function openSessions(person: PersonId, host: ServerHost, context: Context): Promise<readonly Option[]> {
	const rows = await rolePlaces(host, person, { kind: SessionWorkspace.name, containers: false, makes: "" }, context);

	return rows
		.filter(({ role }) => role !== "viewer")
		.toSorted((a, b) => (b.activity?.touchedAt ?? 0) - (a.activity?.touchedAt ?? 0))
		.slice(0, SESSIONS_MAX)
		.map(({ workspace, name, path }) => ({
			to: { kind: "session", session: sessionOf(workspace) },
			name,
			path: namesOf(path.slice(0, -1)),
			reason: { kind: "chosen" },
		}));
}

async function rolePlaces(
	host: ServerHost,
	person: PersonId,
	which: { readonly kind: string; readonly containers: boolean; readonly makes: string },
	context: Context,
) {
	return asPerson(
		host,
		person,
		async (ctx) => {
			const { list } = await ctx.get(RolePlaces, { under: PI_WORKSPACE, activity: true, ...which });
			const watch = await list.watch(ctx);
			await watch.stop();

			return watch.value.rows;
		},
		context,
	);
}

/** The names on a path without Pi's own. */
const namesOf = (path: readonly { readonly name: string }[]): string =>
	path
		.slice(1)
		.map(({ name }) => name)
		.join(" / ");
