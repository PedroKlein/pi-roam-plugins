// What happens in Roam that a routine waits for. The clock has each event look around every few seconds: it tells what
// is new from what it saw last, keeps it, and has the routine come for it.
import {
	arr,
	type FacetHost,
	forbidden,
	int,
	invalid,
	lit,
	obj,
	oneOf,
	type PiRoamPrincipal,
	SelectionList,
	type SelectionRow,
	type SessionId,
	type Static,
	str,
	union,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, type SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Happening, RoamEvent, Routine, Rules, type Start, TEXT_MAX } from "../contract.ts";
import { routinesPlugin } from "../plugin.ts";
import { isAsking } from "./agent.ts";
import { Clock } from "./clock.ts";
import { happeningWords } from "./happening-words.ts";
import { isOpenIn, thingOf } from "./parts.ts";
import type { ServerCtx } from "./people.ts";

const LOOK_MS = 5000;
const KEPT = 20;

/** The routine asks for what happened since it asked last: this much more, as the two run beside each other. */
const OVERLAP_MS = 2000;

const NEVER: Happening = { kind: "session", is: "failed" };

const HappeningValue = routinesPlugin.thingValue(RoamEvent, "happening", {
	version: 1,
	schema: union([
		obj({ kind: lit("session"), is: oneOf("done", "failed", "asks") }),
		obj({ kind: lit("routine"), routine: str<WorkspaceId>(), is: oneOf("ended", "done", "failed") }),
	]),
	empty: NEVER,
});

const Seen = obj({ row: str(), is: oneOf("busy", "idle", "failed", "asks"), answeredAt: int() });

type Seen = Static<typeof Seen>;

const Happened = obj({ at: int(), key: str(), title: str(), text: str() });

/** How things stood at `at`, when it last saw a change (0 before the first look), and what happened lately. */
const SeenValue = routinesPlugin.thingValue(RoamEvent, "seen", {
	version: 1,
	schema: obj({ at: int(), name: str(), rows: arr(Seen), happened: arr(Happened) }),
	empty: { at: 0, name: "", rows: [], happened: [] },
});

/** The sessions of a place, the ones that changed last first. */
export const SessionsHere = routinesPlugin.selection("sessions-here", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** Serves every event. */
export function serveEvents(host: FacetHost<PiRoamPrincipal>): void {
	thingServer(host, RoamEvent, {
		values: [HappeningValue, SeenValue],
		making: async ({ thing, workspace, input }, ctx) => {
			await allowed(input, workspace, ctx);
			await HappeningValue.start(thing, input, ctx);
			await (await ctx.get(Clock, {})).set({ thing, workspace, kind: "event", at: Date.now() }, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const happening = HappeningValue.at(self, thing);
			const seen = SeenValue.at(self, thing);
			const clock = self.get(Clock, {});
			const runtime = self.registry(ServerRuntime);

			return {
				label: () => self.derive([happening.value, seen.value], ([on, { name }]) => happeningWords(on, name)),
				happening: () => happening.value,
				setHappening: async (next, given) => {
					await runtime.value.host.root(async (ctx) => allowed(next, workspace, ctx), given);
					await seen.update((now) => ({ ...now, at: 0, name: "", rows: [] }), given);
					await happening.update(() => next, given);

					return clock.set({ thing, workspace, kind: "event", at: Date.now() }, given);
				},
				look: async ({ since, now }) =>
					Promise.resolve({
						starts: seen.value.value.happened
							.filter(({ at }) => at > since - OVERLAP_MS && at <= now)
							.map(({ key, title, text }) => ({ key, title, text })),
						again: 0,
					}),
				step: async (_args, given) => {
					if (caller.kind !== "server") {
						throw forbidden("Only the plugin's own clock does this.");
					}

					return runtime.value.host.root(async (ctx) => {
						const at = Date.now();
						const before = seen.value.value;
						const on = happening.value.value;

						const { name, rows, starts } =
							on.kind === "session"
								? await sessionsNow(on.is, workspace, before, runtime.value, ctx)
								: await routineNow(on, workspace, before.at, ctx);

						const fresh = starts.filter(({ key }) => before.happened.every((each) => each.key !== key));
						const news = fresh.length > 0 || name !== before.name;

						if (news || before.at === 0 || JSON.stringify(rows) !== JSON.stringify(before.rows)) {
							const happened = fresh.map((start) => ({ at: Date.now(), ...start }));

							await seen.update(
								(now) => ({ at, name, rows, happened: [...happened, ...now.happened].slice(0, KEPT) }),
								ctx,
							);
						}

						const rules = news ? await thingOf(Rules, workspace, ctx) : undefined;

						if (rules !== undefined) {
							await clock.set({ thing: rules, workspace, kind: "routine", at: Date.now() }, ctx);
						}

						return Date.now() + LOOK_MS;
					}, given);
				},
			};
		},
	});
}

interface Now {
	/** The other routine's. */
	readonly name: string;
	readonly rows: Seen[];
	readonly starts: readonly Start[];
}

const placeOf = async (routine: WorkspaceId, ctx: ServerCtx): Promise<WorkspaceId> => {
	const { parent } = (await ctx.get(Workspace, { workspace: routine })).info.value;

	if (parent === null) {
		throw new Error("a routine is in a place");
	}

	return parent;
};

/** The sessions of the routine's place now, and what became of those it saw before. */
async function sessionsNow(
	is: Extract<Happening, { kind: "session" }>["is"],
	routine: WorkspaceId,
	before: { readonly at: number; readonly rows: readonly Seen[] },
	runtime: ServerRuntime,
	ctx: ServerCtx,
): Promise<Now> {
	const place = await placeOf(routine, ctx);
	const { list } = await ctx.get(SelectionList, { screen: "events", selection: SessionsHere.name, workspace: place });
	const known = new Map(before.rows.map((each) => [each.row, each]));
	const rows: Seen[] = [];
	const starts: Start[] = [];

	for (const row of (await until(list, () => true, ctx)).rows) {
		const was = known.get(row.row);
		const stands = seenOf(row);
		const asks = is === "asks" && (await isAsking(row.row as string as SessionId, runtime, ctx));
		const now: Seen = asks ? { ...stands, is: "asks" } : stands;
		const answered = now.is === "idle" && now.answeredAt > (was?.answeredAt ?? before.at);
		const came = is === "done" ? answered : now.is === is && was?.is !== is;

		// Until it has said its last word, an answer of a busy session is still to come.
		rows.push(now.is === "busy" && was !== undefined ? { ...now, answeredAt: was.answeredAt } : now);

		if (before.at > 0 && came && (await countsIn(row.row as WorkspaceId, place, ctx))) {
			starts.push(await sessionStart(is, row, now, ctx));
		}
	}

	return { name: "", rows, starts };
}

/** Whether a session may start a routine of `place`: one that is open to its people, and no run of a routine. */
async function countsIn(session: WorkspaceId, place: WorkspaceId, ctx: ServerCtx): Promise<boolean> {
	const above = (await ctx.get(Workspace, { workspace: await placeOf(session, ctx) })).info.value;

	return above.kind !== Routine.name && (await isOpenIn(session, place, ctx));
}

function seenOf({ row, summary }: SelectionRow): Seen {
	const { run = "idle", busy = 0, answeredAt = 0 } = (summary ?? {}) as Partial<SessionSummary>;

	if (run === "failed") {
		return { row, is: "failed", answeredAt };
	}

	return { row, is: busy > 0 || run === "busy" ? "busy" : "idle", answeredAt };
}

const SAID = { done: "has answered", failed: "failed", asks: "waits for a person" } as const;

async function sessionStart(
	is: keyof typeof SAID,
	{ row, name }: SelectionRow,
	{ answeredAt }: Seen,
	ctx: ServerCtx,
): Promise<Start> {
	const title = `"${name}" ${SAID[is]}`.slice(0, 200);
	const session = row as string as SessionId;
	const facts = `${title}. Its session is ${session}.`;

	if (is !== "done") {
		return { key: `${session}:${is}:${String(Date.now())}`, title, text: facts };
	}

	const { answers } = await (await ctx.get(SessionControl, { session })).answer({}, ctx);

	return {
		key: `${session}:${String(answeredAt)}`,
		title,
		text: `${facts} It said:\n${answers[0]?.text ?? ""}`.slice(0, TEXT_MAX),
	};
}

/** What the other routine's runs came to after `since`. */
async function routineNow(
	{ routine: other, is }: Extract<Happening, { kind: "routine" }>,
	routine: WorkspaceId,
	since: number,
	ctx: ServerCtx,
): Promise<Now> {
	const rules = await thingOf(Rules, other, ctx);

	if (rules === undefined || !(await isOpenIn(other, await placeOf(routine, ctx), ctx))) {
		return { name: "", rows: [], starts: [] };
	}

	const { name } = (await ctx.get(Workspace, { workspace: other })).info.value;
	const held = withTicks(await ctx.get(Rules.contract, { workspace: other, thing: rules }), "read");

	const ends = (held?.runs.value ?? []).filter(({ endedAt, state }) => {
		const well = state === "done" || state === "nothing";

		return since > 0 && endedAt > since && (is === "ended" || (is === "done" ? well : state === "failed"));
	});

	return {
		name,
		rows: [],
		starts: ends.map(({ run, state, note, session }) => ({
			key: run,
			title: `"${name}" ${state === "failed" ? "failed" : "ended"}`.slice(0, 200),
			text: [
				`The routine "${name}" ended: ${state}${note === "" ? "" : `, ${note}`}.`,
				...(session === null ? [] : [`Its session is ${session}.`]),
			].join(" "),
		})),
	};
}

/** Refuses a routine that isn't here to be seen, and routines that would start each other for ever. */
async function allowed(on: Happening, routine: WorkspaceId, ctx: ServerCtx): Promise<void> {
	if (on.kind === "session") {
		return;
	}

	const { kind } = (await ctx.get(Workspace, { workspace: on.routine })).info.value;

	if (kind !== Routine.name || !(await isOpenIn(on.routine, await placeOf(routine, ctx), ctx))) {
		throw invalid("args", "That routine isn't in this place, or not open to everyone here.");
	}

	for (let next: WorkspaceId | undefined = on.routine; next !== undefined; next = await startedBy(next, ctx)) {
		if (next === routine) {
			throw invalid("args", "These routines would start each other for ever.");
		}
	}
}

/** The routine whose end starts `routine`. */
async function startedBy(routine: WorkspaceId, ctx: ServerCtx): Promise<WorkspaceId | undefined> {
	const thing = await thingOf(RoamEvent, routine, ctx);

	const held =
		thing === undefined
			? undefined
			: withTicks(await ctx.get(RoamEvent.contract, { workspace: routine, thing }), "see");

	const on = held?.happening.value;

	return on?.kind === "routine" ? on.routine : undefined;
}
