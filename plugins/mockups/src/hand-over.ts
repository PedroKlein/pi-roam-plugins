// What Mockups kept itself before Artifacts did: comments, looks and design systems. When the server starts, all of it is
// handed over, and nothing of it stays here.
import {
	type Ctx,
	contribute,
	type FacetHost,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	SelectionList,
	type ThingId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, serveSelections, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { Keeping } from "../artifacts/contract.ts";
import { SYSTEM } from "../artifacts/studio.ts";
import { mockupsPlugin } from "../plugin.ts";
import { CheckStore, OldSystem, type OldSystemId } from "./checks.ts";
import { MockupStore } from "./store.ts";

const OldSystems = mockupsPlugin.selection("old-systems", {
	kinds: [OldSystem],
	depth: "everything",
	sort: [{ by: "name", dir: "asc" }],
});

export function handOver(host: FacetHost<PiRoamPrincipal>): void {
	serveSelections(host, [OldSystems]);

	thingServer(host, OldSystem, {
		deleted: async (system, ctx) => {
			await (await ctx.get(CheckStore, {})).forgetSystem({ system }, ctx);
		},
		implement: () => ({}),
	});

	contribute(host, mockupsPlugin.id("hand-over"), (self) => {
		const runtime = self.registry(ServerRuntime);

		self.onLive(async (live) =>
			runtime.value.host.root(async (ctx) => {
				await handOverComments(ctx);
				await handOverLooks(ctx);
			}, live),
		);
	});
}

async function handOverComments(ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const old = await ctx.get(MockupStore, {});

	for (let next = await old.oldComments({}, ctx); next !== null; next = await old.oldComments({}, ctx)) {
		const { mockup, comments } = next;
		await (await ctx.get(Keeping, { artifact: mockup })).adopt({ comments }, ctx);
		await old.forgetComments({ mockup }, ctx);
	}
}

/** Looks first get the design systems' new ids, and an old system goes only when no look names it any more. */
async function handOverLooks(ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const old = await ctx.get(CheckStore, {});
	const things = await ctx.get(Things, {});
	const made = new Map<ThingId, ThingId>();

	for (const { row, name, parent } of await oldSystems(ctx)) {
		const system = await old.oldSystem({ system: row as OldSystemId }, ctx);

		if (system !== null) {
			const by = { kind: "plugin", plugin: mockupsPlugin.name } as const;
			const input = { system };
			made.set(row as ThingId, (await things.make({ kind: SYSTEM, workspace: parent, name, input, by }, ctx)).thing);
		}
	}

	for (let some = await old.oldStyles({}, ctx); some.length > 0; some = await old.oldStyles({}, ctx)) {
		for (const { mockup, style } of some) {
			const { from } = style;
			const system = from.kind === "system" ? made.get(from.system) : undefined;
			const now = system === undefined ? style : { ...style, from: { kind: "system", system } as const };
			await (await ctx.get(Keeping, { artifact: mockup })).adoptLook({ style: now }, ctx);
			await old.forgetStyle({ mockup }, ctx);
		}
	}

	for (const thing of made.keys()) {
		await things.remove({ thing }, ctx);
	}
}

async function oldSystems(ctx: Ctx<PiRoamPrincipal>) {
	const systems = await ctx.get(SelectionList, {
		screen: mockupsPlugin.id("hand-over"),
		selection: OldSystems.name,
		workspace: PI_WORKSPACE,
	});

	const list = await systems.list.watch(ctx);
	list.start(async () => Promise.resolve());

	try {
		while (list.value.moreAfter) {
			await systems.more(ctx);
		}

		return [...list.value.rows];
	} finally {
		await list.stop();
	}
}
