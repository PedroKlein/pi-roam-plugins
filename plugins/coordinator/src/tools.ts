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
	nul,
	obj,
	opt,
	type PiRoamPrincipal,
	SessionId,
	str,
} from "@earendil-works/pi-roam/v1";
import { ControlAnswer } from "@earendil-works/pi-roam/v1/sessions";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import { answered, defineTool, getThingWith, type HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk, type DeskId, Standing, Start, Thread } from "../contract.ts";

const session = described(SessionId, "The thread.");

type Held = Awaited<ReturnType<typeof heldBy>>;

const heldBy = async (at: DeskId, ctx: Ctx<PiRoamPrincipal>) => getThingWith(Desk, at, "coordinate", ctx);

const withDesk = async <T extends JsonValue>(
	at: DeskId,
	work: (held: Held, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	context: Context,
) => answered(await chord(async (ctx) => work(await heldBy(at, ctx), ctx), context));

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
			description: "Gives a thread more to do or to know. One that works takes it at its next step.",
			parameters: obj({ session, message: str({ min: 1, max: 50_000 }) }),
			structuredOutputSchema: nul(),
			execute: async (asked, { callId }, context) =>
				withDesk(at, async (held, ctx) => held.tell({ ...asked, call: keyOf(callId) }, ctx), context),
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
			description: "Every thread and how it stands. For when someone asks; reports come by themselves.",
			parameters: obj({}),
			structuredOutputSchema: arr(Standing),
			execute: async (_args, _api, context) => withDesk(at, async (held, ctx) => held.look({}, ctx), context),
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
