// Which look a mockup gets: a design system its session has, a starter, or none.
import {
	type Ctx,
	idOf,
	invalid,
	type PiRoamPrincipal,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { type Style, type StyleFrom, type SystemId, SystemKind } from "../contract.ts";
import { STARTERS } from "./starters.ts";
import { StyleStore } from "./style-store.ts";

/** A design system as a session has it. */
export interface HadSystem {
	readonly id: SystemId;
	readonly name: string;
}

/** The design systems a session has, its own and those of the places above, nearest last. */
export async function systemsIn(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<HadSystem[]> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: SystemKind.name, from: "" });
	const { rows } = await until(list, () => true, ctx);

	return rows.flatMap((row) => {
		const id = row.hidden ? undefined : idOf(SystemKind, row);

		return id === undefined ? [] : [{ id, name: row.name }];
	});
}

/** The look `before` becomes with a change; a system must be one that the session has. */
export async function styleFrom(
	workspace: WorkspaceId,
	{ from, tuned }: { readonly from?: StyleFrom; readonly tuned?: Style["tuned"] },
	before: Style,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Style> {
	const next = from === undefined ? before : { ...(await lookOf(workspace, from, ctx)), tuned: [] };

	return { ...next, tuned: known(next, tuned ?? next.tuned) };
}

async function lookOf(
	workspace: WorkspaceId,
	from: StyleFrom,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Omit<Style, "tuned">> {
	if (from.kind === "none") {
		return { from, name: "", look: null };
	}

	if (from.kind === "starter") {
		return { from, name: from.starter, look: STARTERS[from.starter] };
	}

	const found = (await systemsIn(workspace, ctx)).find(({ id }) => id === from.system);

	if (found === undefined) {
		throw invalid("args", "This session has no such design system.");
	}

	return { from, name: found.name, look: await (await ctx.get(StyleStore, {})).system({ system: found.id }, ctx) };
}

function known({ look }: Omit<Style, "tuned">, tuned: Style["tuned"]): Style["tuned"] {
	const names = new Set(look?.tokens.map(({ name }) => name));
	const wrong = tuned.find(({ name }) => !names.has(name));

	if (wrong !== undefined) {
		throw invalid("args", `The look has no token "${wrong.name}". It has: ${[...names].join(", ")}.`);
	}

	return tuned;
}
