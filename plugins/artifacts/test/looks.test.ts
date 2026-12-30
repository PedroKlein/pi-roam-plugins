// Design systems and looks by themselves; Mockups' and Presentations' tests have them on what is drawn.
import assert from "node:assert/strict";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, idOf, ThingsList, until, viewer, withTicks } from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	owner,
	person,
	TEST_MODEL_PROVIDER,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { SystemKind } from "../contract.ts";
import type { Style } from "../share/looks.ts";
import { dressFor } from "../src/dress.ts";
import { STARTERS } from "../src/starters.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

it("leaves the fonts of a screen without a look alone", () => {
	const kit = { icons: {}, aliases: {}, fonts: { Figtree: "AAAA" } };
	const html = "<style>body{font-family:Figtree,sans-serif}</style>";
	const none: Style = { from: { kind: "none" }, name: "", look: null, tuned: [] };
	const work: Style = { ...none, from: { kind: "starter", starter: "work" }, look: STARTERS.work };
	assert.doesNotMatch(dressFor(none, html, "light", kit).css, /@font-face/u);
	assert.match(dressFor(work, html, "light", kit).css, /@font-face/u);
});

it("lets a Viewer see a design system but not change it", async () => {
	const t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	const h = await testHarness(t, { plugins: [ROOT] }, context);
	const { workspace } = h;

	try {
		const by = { kind: "person", person: (await owner(t, context)).person } as const;

		await t.host.root(async (ctx) => {
			const input = { system: STARTERS.work };
			await makeThing(await ctx.get(Things, {}), SystemKind, { workspace, name: "Trail look", input, by }, ctx);
		}, context);

		const vera = await person(t, { name: "Vera", in: [workspace], role: viewer }, context);

		await (await t.client(vera, context)).root(async (ctx) => {
			const { list } = await ctx.get(ThingsList, { workspace, kind: SystemKind.name, from: "" });
			const { rows } = await until(list, (each) => each.rows.length > 0, within("the system's row", ctx));
			const row = rows[0];
			const thing = row === undefined ? undefined : idOf(SystemKind, row);
			assert.ok(thing);
			const ref = await ctx.get(SystemKind.contract, { workspace, thing });
			assert.ok(withTicks(ref, "read"));
			assert.equal(withTicks(ref, "edit"), undefined);
		}, context);
	} finally {
		await h.close(context);
		await t.close(context);
	}
});
