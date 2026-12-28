// Which coordinators may write to each other, what people call them, and who reads them, as the server sees it.
import {
	callerKeyOf,
	invalid,
	type KindName,
	type PersonId,
	PI_WORKSPACE,
	SelectionList,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { People, RolePersons, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { Desks, type Reader } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { placed, type ServerCtx } from "./standing.ts";

/** Roam's own rule for which sessions may write to each other: those that share one of these. */
const MESSAGES = "pi.agent-to-agent.messages" as KindName;

interface Network {
	readonly thing: ThingId;
	readonly place: WorkspaceId;
}

/** A coordinator that takes messages from others. */
export interface Coordinator {
	readonly session: SessionId;
	/** What people call it, seen from the coordinator that asks. */
	readonly title: string;
	readonly name: string;
}

async function networkOf(session: SessionId, ctx: ServerCtx): Promise<Network | undefined> {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: MESSAGES, from: "" });
	const nearest = (await until(list, () => true, ctx)).rows.findLast((row) => !row.hidden);

	return nearest && { thing: nearest.thing, place: nearest.from ?? session };
}

/** The place `session` coordinates, or its own name when that wouldn't tell it from `other`. */
export async function titleOf(session: SessionId, other: SessionId, ctx: ServerCtx): Promise<string> {
	const [own, beside] = [await placed(session, ctx), await placed(other, ctx)];
	const place = own?.parent;
	const pi = await (await ctx.get(Things, {})).pi({}, ctx);

	return place === undefined || place === null || place === pi || place === beside?.parent
		? (own?.name ?? "")
		: ((await placed(place, ctx))?.name ?? "");
}

/** Every coordinator but `session` itself. A Private one takes no messages, so nobody learns of it here. */
async function others(session: SessionId, ctx: ServerCtx): Promise<readonly Coordinator[]> {
	const desks = await ctx.get(SelectionList, {
		screen: `${coordinatorPlugin.id("others")}:${session}`,
		selection: Desks.name,
		workspace: PI_WORKSPACE,
	});

	const list = await desks.list.watch(ctx);
	list.start(async () => Promise.resolve());

	try {
		while (list.value.moreAfter) {
			await desks.more(ctx);
		}

		const found = await Promise.all(
			list.value.rows.map(async ({ parent }) => {
				const each = sessionOf(parent);
				const at = each === session ? undefined : await placed(each, ctx);

				return at === undefined || at.hidden
					? []
					: [{ session: each, name: at.name, title: await titleOf(each, session, ctx) }];
			}),
		);

		return found.flat();
	} finally {
		await list.stop();
	}
}

/** The coordinators `session` may write to. */
export async function reachable(session: SessionId, ctx: ServerCtx): Promise<readonly Coordinator[]> {
	const mine = await networkOf(session, ctx);

	const open = await Promise.all(
		(await others(session, ctx)).map(async (each) =>
			mine !== undefined && (await networkOf(each.session, ctx))?.thing === mine.thing ? [each] : [],
		),
	);

	return open.flat();
}

/** The coordinator called `asked`, by its id, its place or its name; refused where `session` may not write to it. */
export async function addressee(session: SessionId, asked: string, ctx: ServerCtx): Promise<Coordinator> {
	const said = asked.trim().toLowerCase();
	const all = await others(session, ctx);
	const byId = all.filter((each) => each.session === asked.trim());
	const byTitle = all.filter(({ title }) => title.toLowerCase() === said);
	const byName = all.filter(({ name }) => name.toLowerCase() === said);
	const [found, ...more] = [byId, byTitle, byName].find((some) => some.length > 0) ?? [];

	if (found === undefined) {
		throw invalid("args", `There is no coordinator "${asked}". \`list_coordinators\` has those you can write to.`);
	}

	if (more.length > 0) {
		throw invalid("args", `Several coordinators are called "${asked}". Give the id from \`list_coordinators\`.`);
	}

	await needNetwork(session, found, ctx);

	return found;
}

async function needNetwork(session: SessionId, { session: to, title }: Coordinator, ctx: ServerCtx): Promise<void> {
	const [mine, theirs] = [await networkOf(session, ctx), await networkOf(to, ctx)];

	if (mine === undefined || theirs === undefined) {
		throw invalid("args", `Messages between sessions are off ${mine === undefined ? "here" : `in ${title}`}.`);
	}

	if (mine.thing !== theirs.thing) {
		const [here, there] = [await placed(mine.place, ctx), await placed(theirs.place, ctx)];

		throw invalid(
			"args",
			`You can't write to ${title}: messages between ${here?.name ?? ""} and ${there?.name ?? ""} are blocked. ` +
				"An admin can change that in the settings of either place, under Agent to agent.",
		);
	}
}

const answerAt = async (workspace: WorkspaceId, thing: ThingId | WorkspaceId, person: PersonId, ctx: ServerCtx) =>
	(await ctx.get(Things, {})).answerOf({ workspace, thing, callerKey: callerKeyOf({ kind: "person", person }) }, ctx);

/** Who can open `session` now. */
export async function readersOf(session: SessionId, ctx: ServerCtx): Promise<readonly Reader[]> {
	const { persons } = await ctx.get(RolePersons, { workspace: PI_WORKSPACE });
	const people = await ctx.get(People, {});

	const found = await Promise.all(
		(await until(persons, () => true, ctx)).map(async (person) =>
			(await answerAt(session, session, person, ctx)) === null
				? []
				: [(await people.named({ person }, ctx)) ?? { person, name: "" }],
		),
	);

	return found.flat();
}

/** Whether `person` may give the agent of `session` work. */
export async function mayWork(session: SessionId, person: PersonId, ctx: ServerCtx): Promise<boolean> {
	const { list } = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "here" });
	const [agent] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;

	return agent !== undefined && (await answerAt(session, agent.thing, person, ctx))?.ticks.includes("send") === true;
}
