// Moves a session that starts on a sandbox to a box of its own, before its worker runs. The box is made when the session
// first works in it. When that fails its tools say why: they never fall back to This device.
import { setTimeout } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT,
	type Context,
	type Ctx,
	callerKeyOf,
	contribute,
	type FacetHost,
	idOf,
	type PiRoamPrincipal,
	type SessionId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import {
	makeThing,
	ServerRuntime,
	Things,
	type WorkerRunner,
	WorkerRunnerWraps,
} from "@earendil-works/pi-roam/v1/server";
import { reconnectMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Box, type BoxId, Sandbox, type SandboxId } from "../contract.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { Boxes } from "./kept.ts";
import { isNowhere } from "./sandbox.ts";
import { mayUseThisDevice, thisDevice } from "./this-device.ts";

/**
 * How long a session waits for its box before it starts without it. Then it has the instructions of the code from its
 * first message on; Roam itself gives up on a session after 60 seconds.
 */
const AWAITED_MS = 20_000;

type ServerCtx = Ctx<PiRoamPrincipal>;

/** Has sessions settle before they start. Apart from the machines' connectors, so that a fault there stops no session's move. */
export function contributeSettling(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, sandboxesPlugin.id("settling"), (self) => {
		const runtime = self.registry(ServerRuntime);

		self.contribute(WorkerRunnerWraps, (inner) =>
			settling(inner, async (session, context) => {
				const { host: server } = runtime.value;

				/** In the background, for as long as it takes; what went wrong is kept with the box. */
				const ready = async (box: BoxId): Promise<void> =>
					server.root(async (ctx) => {
						await (await ctx.get(Boxes, {})).ready({ session }, ctx);
						await reconnectMachine(box as string as MachineId, ctx);
					}, BACKGROUND_CONTEXT);

				await server.root(async (ctx) => settle(session, ready, ctx), context);
			}),
		);
	});
}

const settling = (
	inner: WorkerRunner,
	first: (session: SessionId, context: Context) => Promise<void>,
): WorkerRunner => ({
	start: async (address, context) => {
		await first(address.params.session, context);

		return inner.start(address, context);
	},
	stop: async (session) => inner.stop(session),
	retry: (session) => {
		inner.retry(session);
	},
	remove: async (session, context) => inner.remove(session, context),
	stored: async (context) => inner.stored(context),
	state: () => inner.state(),
	pids: () => inner.pids(),
	reload: async (context) => inner.reload(context),
});

async function settle(session: SessionId, ready: (box: BoxId) => Promise<void>, ctx: ServerCtx): Promise<void> {
	const workspace = session as string as WorkspaceId;
	const things = await ctx.get(Things, {});
	const list = await ctx.get(ThingsList, { workspace, kind: AgentKind.name, from: "" });
	const [row] = (await until(list.list, ({ rows }) => rows.length > 0, ctx)).rows;
	const thing = row === undefined ? undefined : idOf(AgentKind, row);

	if (thing === undefined) {
		return;
	}

	const agent = await ctx.get(AgentKind.contract, { workspace, thing });
	const at = agent.location.value;

	const picked =
		at === null
			? null
			: await things.answerOf({ workspace, thing: at.machine, callerKey: callerKeyOf({ kind: "server" }) }, ctx);

	if (at === null || picked?.kind !== Sandbox.name) {
		return;
	}

	const sandbox = await ctx.get(Sandbox.contract, { workspace, thing: at.machine as string as SandboxId });
	const given = must(withTicks(sandbox, "see")).making.value;
	const source = isNowhere(at.folder) ? "" : at.folder;
	const copies = given.copies && (source === "" || given.anyone || (await mayUseThisDevice(workspace, ctx)));
	const making = { ...given, copies };

	const boxes = await ctx.get(Boxes, {});
	const folder = await boxes.make({ session, name: picked.name, making, source }, ctx);
	const by = { kind: "plugin", plugin: sandboxesPlugin.name } as const;

	const made = await makeThing(
		things,
		Box,
		{ workspace, name: picked.name, input: {}, by, key: `box/${session}` },
		ctx,
	);

	await Promise.race([ready(made.thing).catch(() => undefined), setTimeout(AWAITED_MS, undefined, { ref: false })]);
	// A role on the machine, not hiding it: a session's starter is its Admin and could show it again.
	const pi = await ctx.get(Workspace, { workspace: await things.pi({}, ctx) });
	const party = { kind: "agent", session } as const;
	await must(withTicks(pi, "share")).setRole({ party, role: "none", thing: await thisDevice(ctx) }, ctx);
	await must(withTicks(agent, "configure")).moveLocation({ location: { machine: made.thing, folder } }, ctx);
}

function must<T>(value: T | undefined): T {
	if (value === undefined) {
		throw new Error("The server may do this");
	}

	return value;
}
