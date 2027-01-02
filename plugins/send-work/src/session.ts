// Sessions the server starts, writes to, moves and deletes as the person whose work it is.
import {
	type Context,
	idOf,
	MyMarks,
	type PersonId,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionModels } from "@earendil-works/pi-roam/v1/providers";
import { placedLocation } from "@earendil-works/pi-roam/v1/server/environments";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { AgentConversation, AgentKind, ReadAt, ROOT_MAIN, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { asPerson, type Root, type ServerHost } from "./people.ts";

const NAME_MAX = 60;

/** Where a session works: a place, and a folder on This device (`""`: the place's own choice). */
export interface Spot {
	readonly workspace: WorkspaceId;
	readonly folder: string;
}

interface Start extends Spot {
	readonly name: string;
	/** Left out: the one new sessions there start with. */
	readonly model?: ModelChoice;
}

export async function startSession(
	person: PersonId,
	{ workspace, folder, name, model }: Start,
	host: ServerHost,
	context: Context,
): Promise<SessionId> {
	const input = await host.root(async (ctx) => {
		const usual = await nearestDefaults(workspace, ctx);
		const chosen = model ?? (usual.model === null ? await firstModel(workspace, ctx) : undefined);
		const machine = folder === "" ? undefined : await machineOf(folder, workspace, usual.location, ctx);

		return {
			nameFromFirstMessage: true,
			...(chosen === undefined ? {} : { model: chosen }),
			...(machine === undefined ? {} : { location: { kind: "folder", location: { machine, folder } } as const }),
		};
	}, context);

	const session = await asPerson(
		host,
		person,
		async (ctx) => {
			const make = withTicks(await ctx.get(Workspace, { workspace }), "make");

			if (make === undefined) {
				throw new Error("You can't start sessions there.");
			}

			const args = { kind: SessionWorkspace.name, name: firstLine(name), input };

			return sessionOf((await make.makeWorkspace(args, ctx)).workspace);
		},
		context,
	);

	// Roam shows answers as unread only to who has read up to some time there.
	await markRead(person, session, 1, host, context);

	return session;
}

/** Writes `text` in the session's main chat. Said again with the same `id`, it is heard once. */
export async function tellSession(
	person: PersonId,
	session: SessionId,
	text: string,
	id: string,
	host: ServerHost,
	context: Context,
): Promise<void> {
	await asPerson(
		host,
		person,
		async (ctx) => {
			const { main } = await agentOf(session, ctx);
			const conversation = main.value ?? ROOT_MAIN;
			const chat = withTicks(await ctx.get(AgentConversation, { session, conversation }), "send");

			if (chat === undefined) {
				throw new Error("You can't write in that session.");
			}

			await chat.submit({ parts: [text], whenBusy: "steer", requestId: id }, ctx);
		},
		context,
	);
}

/** The person read what the session answered until `at`. Refused when they have read further. */
export async function markRead(
	person: PersonId,
	session: SessionId,
	at: number,
	host: ServerHost,
	context: Context,
): Promise<void> {
	await asPerson(
		host,
		person,
		async (ctx) => {
			const row = session as string as WorkspaceId;
			await (await ctx.get(MyMarks, {})).set({ workspace: row, row, mark: ReadAt.name, value: at }, ctx);
		},
		context,
	);
}

/** Moves a session with its chat, and its work to `folder` or where the new place usually works, if it says. */
export async function moveSession(
	person: PersonId,
	session: SessionId,
	{ workspace: to, folder }: Spot,
	host: ServerHost,
	context: Context,
): Promise<void> {
	await inParent(host, person, session, context, async (parent, from, ctx) => {
		if (from !== to) {
			await parent.moveWorkspace({ workspace: session, to }, ctx);
		}
	});

	const location = await host.root(async (ctx) => {
		const usual = (await nearestDefaults(to, ctx)).location;

		if (folder !== "") {
			return { machine: await machineOf(folder, to, usual, ctx), folder };
		}

		return usual?.kind === "folder" ? usual.location : undefined;
	}, context);

	if (location === undefined) {
		return;
	}

	await asPerson(
		host,
		person,
		async (ctx) => {
			const agent = await agentOf(session, ctx);
			const conversation = agent.main.value ?? ROOT_MAIN;
			await withTicks(agent, "configure")?.moveLocation({ conversation, location }, ctx);
		},
		context,
	);
}

/** Deletes the session for good. One that is gone already is left. */
export async function removeSession(
	person: PersonId,
	session: SessionId,
	host: ServerHost,
	context: Context,
): Promise<void> {
	await inParent(host, person, session, context, async (parent, _from, ctx) => {
		await parent.removeWorkspace({ workspace: session }, ctx);
	});
}

async function inParent(
	host: ServerHost,
	person: PersonId,
	session: SessionId,
	context: Context,
	work: (parent: NonNullable<Awaited<ReturnType<typeof movable>>>, from: WorkspaceId, ctx: Root) => Promise<void>,
): Promise<void> {
	await asPerson(
		host,
		person,
		async (ctx) => {
			const { parent } = (await ctx.get(Workspace, { workspace: session })).info.value;
			const place = parent === null ? undefined : await movable(parent, ctx);

			if (parent === null || place === undefined) {
				throw new Error("You can't move sessions there.");
			}

			await work(place, parent, ctx);
		},
		context,
	);
}

const movable = async (workspace: WorkspaceId, ctx: Root) => withTicks(await ctx.get(Workspace, { workspace }), "move");

async function agentOf(session: SessionId, ctx: Root) {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
	const thing = row === undefined ? undefined : idOf(AgentKind, row);

	if (thing === undefined) {
		throw new Error("That session is closed.");
	}

	return ctx.get(AgentKind.contract, { workspace: session, thing });
}

/** The machine sessions there usually start on if it has `folder`, such as a sandbox, else This device. */
async function machineOf(
	folder: string,
	workspace: WorkspaceId,
	usual: Awaited<ReturnType<typeof nearestDefaults>>["location"],
	ctx: Root,
): Promise<MachineId> {
	if (usual !== null) {
		const machine = usual.kind === "folder" ? usual.location.machine : usual.machine;

		const isThere = await placedLocation(workspace, { machine, folder }, ctx).then(
			() => true,
			() => false,
		);

		if (isThere) {
			return machine;
		}
	}

	const { list } = await ctx.get(ThingsList, { workspace, kind: ThisDevice.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;

	return row?.thing as MachineId;
}

/** The model of a new session where the session defaults name none, as Pi Roam's own message box picks it. */
async function firstModel(workspace: WorkspaceId, ctx: Root): Promise<ModelChoice | undefined> {
	const models = await ctx.get(SessionModels, { workspace, agents: "new" });
	await until(models.complete, (complete) => complete, ctx);
	const row = (await models.list?.({ query: "" }, ctx))?.findLast((each) => each.models.length > 0);
	const [first] = row?.models ?? [];

	return row === undefined || first === undefined
		? undefined
		: { provider: row.provider, model: first.model, thinking: "medium" };
}

const firstLine = (text: string): string => (text.trim().split("\n", 1)[0] ?? "").slice(0, NAME_MAX);
