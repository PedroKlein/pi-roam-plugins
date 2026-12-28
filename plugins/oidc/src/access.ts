// What a person and their session's agents may do here, as the file says: the roles of groups, and This device.
import {
	type Ctx,
	type Party,
	type PersonId,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	type SessionId,
	ShareList,
	type ThingId,
	until,
	Workspace,
	type WorkspaceId,
	withAbortSignal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import type { Setup } from "./file.ts";
import { Kept } from "./kept.ts";

const WHOLE = "" as ThingId;

type ServerCtx = Ctx<PiRoamPrincipal>;

/** Remembers the person's groups of the provider, so that the file can give them roles. */
export async function rememberGroups(person: PersonId, way: string, ctx: ServerCtx): Promise<void> {
	const kept = await ctx.get(Kept, {});

	for (const { group, name, source } of await groupsOf(person, ctx)) {
		const isKnown = kept.groups.value.some((known) => known.group === group);

		if (!isKnown && source === way) {
			await kept.keepGroup({ way, name, group, role: null }, ctx);
		}
	}
}

/** Has every known group hold the role the file gives it, and takes back what the file no longer gives. */
export async function settleRoles({ providers }: Setup, ctx: ServerCtx): Promise<void> {
	const kept = await ctx.get(Kept, {});
	const share = await shareOfPi(ctx);
	const rows = await sharedWith(await piOf(ctx), ctx);

	for (const known of kept.groups.value) {
		const groups = providers.find(({ way }) => way === known.way)?.groups;
		const role = groups?.find(({ name }) => name === known.name)?.role ?? null;
		const party = { kind: "group", group: known.group } as const;
		const now = rows.find((row) => row.party.kind === "group" && row.party.group === known.group);

		if (role !== null && now?.role !== role) {
			await share.setRole({ party, role }, ctx);
		} else if (role === null && known.role !== null) {
			await share.unsetRole({ party }, ctx);
		}

		if (role !== known.role) {
			await kept.keepGroup({ ...known, role }, ctx);
		}
	}
}

/**
 * Keeps the person off This device, or gives it back. A row of their own, since one of a group gives way to a role that
 * a person has by name. An owner, and an Admin at Global, may use it all the same.
 */
export async function settleDevice(person: PersonId, off: boolean, ctx: ServerCtx): Promise<void> {
	const kept = await ctx.get(Kept, {});

	if (off === kept.offDevice.value.includes(person)) {
		return;
	}

	const party = { kind: "person", person } as const;

	if (off && (await isOwner(person, ctx))) {
		return;
	}

	const share = await shareOfPi(ctx);
	const thing = await thisDevice(ctx);

	if (off) {
		await share.setRole({ party, role: "none", thing }, ctx);
	} else {
		await share.unsetRole({ party, thing }, ctx);
	}

	await kept.keepOffDevice({ person, off }, ctx);
}

/**
 * Keeps the session's agents off This device once someone but an owner or an Admin at Global can write there: they do
 * what whoever writes asks. Never given back, since what was written stays in the session.
 */
export async function settleAgents(session: SessionId, ctx: ServerCtx): Promise<"kept off" | "trusted"> {
	const admins = (await sharedWith(await piOf(ctx), ctx)).filter(({ role }) => role === "admin");

	if (await isTrusted(session, admins, new Set(), ctx)) {
		return "trusted";
	}

	const share = await shareOfPi(ctx);
	await share.setRole({ party: { kind: "agent", session }, role: "none", thing: await thisDevice(ctx) }, ctx);

	return "kept off";
}

/** Settles the session's agents, then waits until who may write there changes, or for `ms`. */
export async function checkAgents(session: SessionId, ms: number, ctx: ServerCtx): Promise<"kept off" | "trusted"> {
	const { list } = await ctx.get(ShareList, { workspace: session as string as WorkspaceId, thing: WHOLE });
	const seen = JSON.stringify((await until(list, ({ rows }) => rows.length > 0, ctx)).rows);
	const verdict = await settleAgents(session, ctx);

	if (verdict === "trusted") {
		const ends = AbortSignal.timeout(ms);

		await until(
			list,
			({ rows }) => rows.length > 0 && JSON.stringify(rows) !== seen,
			withAbortSignal(ends, ctx),
		).catch((error: unknown) => {
			if (!ends.aborted) {
				throw error;
			}
		});
	}

	return verdict;
}

type Admins = readonly { readonly party: Party }[];

async function isTrusted(session: SessionId, admins: Admins, seen: Set<SessionId>, ctx: ServerCtx): Promise<boolean> {
	seen.add(session);

	for (const { party, owner, role } of await sharedWith(session as string as WorkspaceId, ctx)) {
		if (!owner && role !== "viewer" && !(await isAmong(party, admins, seen, ctx))) {
			return false;
		}
	}

	return true;
}

/** Another session's agents count as whoever writes to them. */
async function isAmong(party: Party, admins: Admins, seen: Set<SessionId>, ctx: ServerCtx): Promise<boolean> {
	const has = (one: (admin: Party) => boolean): boolean => admins.some(({ party: admin }) => one(admin));

	switch (party.kind) {
		case "agent":
			return seen.has(party.session) || isTrusted(party.session, admins, seen, ctx);

		case "group":
			return has((admin) => admin.kind === "group" && admin.group === party.group);

		case "person": {
			if (has((admin) => admin.kind === "person" && admin.person === party.person)) {
				return true;
			}

			const groups = await groupsOf(party.person, ctx);

			return groups.some(({ group }) => has((admin) => admin.kind === "group" && admin.group === group));
		}
	}
}

async function sharedWith(workspace: WorkspaceId, ctx: ServerCtx) {
	const { list } = await ctx.get(ShareList, { workspace, thing: WHOLE });

	return (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
}

async function isOwner(person: PersonId, ctx: ServerCtx): Promise<boolean> {
	const rows = await sharedWith(await piOf(ctx), ctx);

	return rows.some(({ party, owner }) => owner && party.kind === "person" && party.person === person);
}

async function groupsOf(person: PersonId, ctx: ServerCtx) {
	return (await ctx.get(Kept, {})).groupsOf({ person }, ctx);
}

async function piOf(ctx: ServerCtx): Promise<WorkspaceId> {
	return (await ctx.get(Things, {})).pi({}, ctx);
}

async function shareOfPi(ctx: ServerCtx) {
	const share = withTicks(await ctx.get(Workspace, { workspace: PI_WORKSPACE }), "share");

	if (share === undefined) {
		throw new Error("the server itself can't share Global");
	}

	return share;
}

async function thisDevice(ctx: ServerCtx): Promise<ThingId> {
	return (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
}
