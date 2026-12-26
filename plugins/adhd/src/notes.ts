// A person's notes of a session, kept with it on its worker and never told to its agent: messages for later, and notes
// to oneself.
import {
	type Context,
	epochNow,
	type FacetHost,
	forbidden,
	invalid,
	type JsonValue,
	type PersonId,
	type PiRoamPrincipal,
	until,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import type { SendPart } from "@earendil-works/pi-roam/v1/sessions";
import { admitBySessionAccess, defineDoc } from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Note, Notes } from "../contract.ts";
import { adhdPlugin } from "../plugin.ts";

const NOTES_MAX = 200;

type KeptPart = string | (Exclude<SendPart, string> & { readonly subject: JsonValue });

type Kept = Omit<Note, "parts"> & { readonly person: PersonId; readonly parts: KeptPart[] };

const NotesDoc = defineDoc<{ notes: Kept[] }>({
	kind: adhdPlugin.id("notes"),
	version: 1,
	scope: "session",
	initial: () => ({ notes: [] }),
	checkpointWhen: () => true,
});

const NONE: { readonly notes: Kept[] } = { notes: [] };

/** Serves `Notes`: each person has their own. */
export function serveNotes(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Notes,
		(_params, principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const person = principal.kind === "person" ? principal.person : undefined;

			const edit = async <T>(change: (doc: { notes: Kept[] }, mine: PersonId) => T, ctx: Context): Promise<T> => {
				if (person === undefined) {
					throw forbidden("notes are a person's");
				}

				const open = await until(harness, (now) => now !== undefined, ctx);

				if (open === undefined) {
					throw invalid("args", "the session is closed");
				}

				await open.ready(ctx);

				return open.durable.commit(async (tx) => change(await tx.doc(NotesDoc), person), ctx);
			};

			return {
				notes: () =>
					self.derive(
						[
							self.follow(harness, async (open: OpenHarness, observer, ctx) => {
								const observed = await open.durable.observeDoc(NotesDoc, observer, ctx);
								if (observed !== undefined) {
									return observed;
								}

								await open.durable.commit(async (tx) => {
									await tx.doc(NotesDoc);
								}, ctx);

								return (
									(await open.durable.observeDoc(NotesDoc, observer, ctx)) ?? {
										value: NONE,
										detach: () => undefined,
									}
								);
							}),
						],
						([kept]) =>
							kept.notes.filter((note) => note.person === person).map(({ person: _person, ...note }) => note),
					),
				keep: async ({ whom, parts }, ctx) =>
					edit((doc, mine) => {
						if (doc.notes.filter((note) => note.person === mine).length >= NOTES_MAX) {
							throw invalid("args", `a session keeps at most ${String(NOTES_MAX)} notes`);
						}

						const id = uuidv7();
						doc.notes.push({ id, person: mine, whom, parts: parts as KeptPart[], keptAt: epochNow() });

						return { id };
					}, ctx),
				turn: async ({ id, whom }, ctx) =>
					edit((doc, mine) => {
						const note = doc.notes.find((each) => each.id === id && each.person === mine);
						if (note !== undefined) {
							note.whom = whom;
						}

						return null;
					}, ctx),
				remove: async ({ id }, ctx) =>
					edit((doc, mine) => {
						doc.notes = doc.notes.filter((each) => each.id !== id || each.person !== mine);

						return null;
					}, ctx),
			};
		},
		{ admit: admitBySessionAccess(Notes) },
	);
}
