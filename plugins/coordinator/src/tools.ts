// The coordinator's tools.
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
import { answered, type CodeModeTool, defineTool, getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import { Desk, DeskId, Standing, Start, Thread } from "../contract.ts";

const desk = described(DeskId, "Your Coordinator thing.");
const session = described(SessionId, "The thread.");

type Held = Awaited<ReturnType<typeof heldBy>>;

const heldBy = async (at: DeskId, ctx: Ctx<PiRoamPrincipal>) => getThingWith(Desk, at, "coordinate", ctx);

const withDesk = async <T extends JsonValue>(
	at: DeskId,
	work: (held: Held, ctx: Ctx<PiRoamPrincipal>) => Promise<T>,
	context: Context,
) => answered(await chord(async (ctx) => work(await heldBy(at, ctx), ctx), context));

export function deskTools(): readonly CodeModeTool[] {
	return [
		defineTool({
			name: "start",
			description: "Starts a thread on a task. Its report comes to you by itself.",
			parameters: obj({ desk, ...Start }),
			structuredOutputSchema: Thread,
			execute: async ({ desk: at, ...asked }, { callId }, context) =>
				withDesk(at, async (held, ctx) => held.start({ ...asked, call: callId }, ctx), context),
		}),
		defineTool({
			name: "tell",
			description: "Gives a thread more to do or to know. One that works takes it at its next step.",
			parameters: obj({ desk, session, message: str({ min: 1, max: 50_000 }) }),
			structuredOutputSchema: nul(),
			execute: async ({ desk: at, ...asked }, { callId }, context) =>
				withDesk(at, async (held, ctx) => held.tell({ ...asked, call: callId }, ctx), context),
		}),
		defineTool({
			name: "stop",
			description: "Stops what a thread does now.",
			parameters: obj({ desk, session }),
			structuredOutputSchema: obj({ stopped: bool() }),
			execute: async ({ desk: at, ...asked }, _api, context) =>
				withDesk(at, async (held, ctx) => held.stop(asked, ctx), context),
		}),
		defineTool({
			name: "look",
			description: "Every thread and how it stands. For when someone asks; reports come by themselves.",
			parameters: obj({ desk }),
			structuredOutputSchema: arr(Standing),
			execute: async ({ desk: at }, _api, context) => withDesk(at, async (held, ctx) => held.look({}, ctx), context),
		}),
		defineTool({
			name: "answers",
			description: "What a thread answered lately, whole.",
			parameters: obj({
				desk,
				session,
				entries: opt(
					described(int({ min: 1, max: 100 }), "How far back, in messages and tool results. 20 without."),
				),
			}),
			structuredOutputSchema: ControlAnswer,
			execute: async ({ desk: at, entries = 20, ...asked }, _api, context) =>
				withDesk(at, async (held, ctx) => held.answers({ ...asked, entries }, ctx), context),
		}),
	];
}
