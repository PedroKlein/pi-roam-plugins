// The coordinator's tools. The model calls them directly: they are most of what it does.
import { createHash } from "node:crypto";
import {
	arr,
	bool,
	type Context,
	type Ctx,
	described,
	int,
	type JsonValue,
	obj,
	opt,
	type PiRoamPrincipal,
	type Reference,
	SessionId,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { ControlAnswer } from "@earendil-works/pi-roam/v1/sessions";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, type HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Archived, Desk, type DeskId, OnShelf, Shelf, Standing, Start, Thread, Told } from "../contract.ts";

const session = described(SessionId, "The thread.");

type Held = Awaited<ReturnType<typeof heldBy>>;

const heldBy = async (at: DeskId, ctx: Ctx<PiRoamPrincipal>) => getThingWith(Desk, at, "coordinate", ctx);

const withDesk = async <T extends JsonValue>(
	at: DeskId,
	work: (held: Held, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	context: Context,
) => answered(await chord(async (ctx) => work(await heldBy(at, ctx), ctx), context));

const withShelf = async <T>(
	work: (shelf: Reference<typeof Shelf>, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<T> => {
	const { principal } = ctx;

	if (principal?.kind !== "worker") {
		throw new Error("Only a session's agents do this.");
	}

	return work(await ctx.get(Shelf, { session: principal.session }), ctx);
};

/** What a call's line in the chat needs: a settled script keeps nothing else of it. */
const subject = (_args: unknown, outcome?: { readonly structuredOutput: unknown }): Record<string, JsonValue> =>
	outcome === undefined ? {} : { did: outcome.structuredOutput as JsonValue };

/** Some providers' call ids are longer than Roam's request ids may be. */
const keyOf = (callId: string): string => createHash("sha256").update(callId).digest("hex");

/** The tools of the coordinator whose desk is `at`. */
export function deskTools(at: DeskId): readonly HarnessTool[] {
	return [
		defineTool({
			name: "start_thread",
			direct: true,
			scope: "main",
			description: "Starts a thread on a task. Its report comes to you by itself.",
			parameters: obj(Start),
			structuredOutputSchema: Thread,
			execute: async (asked, { callId }, context) =>
				withDesk(at, async (held, ctx) => held.start({ ...asked, call: keyOf(callId) }, ctx), context),
		}),
		defineTool({
			name: "tell_thread",
			direct: true,
			scope: "main",
			description:
				"Gives a thread more to do or to know. One that works takes it at its next step; an archived one is brought " +
				"back first.",
			parameters: obj({ session, message: str({ min: 1, max: 50_000 }) }),
			structuredOutputSchema: Told,
			subject,
			execute: async (asked, { callId }, context) =>
				withDesk(
					at,
					async (held, ctx) => {
						const { session: thread } = asked;
						const told = await withShelf(async (shelf) => shelf.bringBack({ session: thread }, ctx), ctx);
						await held.tell({ ...asked, call: keyOf(callId) }, ctx);

						return told;
					},
					context,
				),
		}),
		defineTool({
			name: "stop_thread",
			direct: true,
			scope: "main",
			description: "Stops what a thread does now.",
			parameters: obj({ session }),
			structuredOutputSchema: obj({ stopped: bool() }),
			execute: async (asked, _api, context) => withDesk(at, async (held, ctx) => held.stop(asked, ctx), context),
		}),
		defineTool({
			name: "list_threads",
			direct: true,
			scope: "main",
			description:
				"Your threads and how they stand. For when someone asks, or to find the one that did earlier work; reports " +
				"come by themselves.",
			parameters: obj({
				archived: opt(described(bool(), "Lists the archived ones instead, the last archived first.")),
			}),
			structuredOutputSchema: union([arr(Standing), arr(OnShelf)]),
			execute: async ({ archived = false }, _api, context) =>
				withDesk(
					at,
					async (held, ctx) =>
						archived
							? withShelf(async (shelf) => shelf.archived({}, ctx), ctx)
							: (await held.look({}, ctx)).filter(({ state }) => state !== "gone"),
					context,
				),
		}),
		defineTool({
			name: "archive_threads",
			direct: true,
			scope: "main",
			description:
				"Archives threads whose work is finished: they leave the lists, with everything in them kept. " +
				"`tell_thread` brings one back.",
			parameters: obj({
				sessions: described(arr(SessionId, { min: 1, max: 100 }), "The threads."),
				said: opt(
					described(
						str({ min: 2, max: 1000 }),
						"What a person wrote since the thread's last report, word for word, that says its work is fine or to " +
							"archive it. Needed for threads with work that isn't merged. It is checked; never make it up.",
					),
				),
			}),
			structuredOutputSchema: Archived,
			subject,
			execute: async ({ sessions, said = "" }, _api, context) =>
				withDesk(
					at,
					async (_held, ctx) => withShelf(async (shelf) => shelf.archive({ sessions, said }, ctx), ctx),
					context,
				),
		}),
		defineTool({
			name: "read_thread",
			direct: true,
			scope: "main",
			description: "What a thread answered lately, whole.",
			parameters: obj({
				session,
				entries: opt(
					described(int({ min: 1, max: 100 }), "How far back, in messages and tool results. 20 without."),
				),
			}),
			structuredOutputSchema: ControlAnswer,
			execute: async ({ entries = 20, ...asked }, _api, context) =>
				withDesk(at, async (held, ctx) => held.answers({ ...asked, entries }, ctx), context),
		}),
	];
}
