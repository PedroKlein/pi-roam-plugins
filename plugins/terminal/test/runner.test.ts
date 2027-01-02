// What the session's worker does for the page, on a real machine with real shells and git.
import assert from "node:assert/strict";
import { afterEach, beforeEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, viewer as viewerRole } from "@earendil-works/pi-roam/v1";
import { person } from "@earendil-works/pi-roam/v1/testing";
import { INFRA, ORDERS, STOREFRONT } from "./machine.ts";
import { type World, world } from "./world.ts";

let w: World;

beforeEach(async () => {
	w = await world();
});

afterEach(async () => {
	await w.close();
});

it("ends a terminal with its app and the app's exit code", async () => {
	const { as, open, ended } = await w.session();
	const terminal = await open("Deploy");
	await as(async (runner, ctx) => runner.run({ terminal, command: "echo pushing; sh -c 'exit 3'" }, ctx));

	assert.equal(await ended(terminal), 3);
	assert.match(await as(async (runner, ctx) => runner.tail({ terminal, lines: 5 }, ctx)), /^pushing$/m);
});

it("names the folders to open in: the repo's worktrees and the workstream's repos", async () => {
	const { as } = await w.session({ folder: w.machine.redesign });
	const { storefront, redesign, orders } = w.machine;
	const name = "storefront";

	assert.deepEqual(await as(async (runner, ctx) => runner.checkouts({}, ctx)), {
		here: { folder: redesign, name, branch: "checkout-redesign", changed: 1, usual: false },
		more: [{ folder: storefront, name, branch: "main", changed: 0, usual: true }],
		repos: [
			{ repo: ORDERS, checkout: { folder: orders, name: "orders-api", branch: "main", changed: 0, usual: true } },
			{ repo: INFRA, checkout: null },
		],
		workstream: [STOREFRONT, ORDERS, INFRA],
	});
});

it("finds a repo's folder, and says when it isn't there", async () => {
	const { as } = await w.session();
	const found = await as(async (runner, ctx) => runner.folderOf({ repo: ORDERS }, ctx));

	assert.equal(found?.folder, w.machine.orders);
	assert.equal(await as(async (runner, ctx) => runner.folderOf({ repo: INFRA }, ctx)), null);
});

it("names the folder itself outside of a repo", async () => {
	const { as } = await w.session({ folder: w.machine.folder });
	const { here, more } = await as(async (runner, ctx) => runner.checkouts({}, ctx));

	assert.equal(here?.folder, w.machine.folder);
	assert.equal(here.branch, undefined);
	assert.deepEqual(more, []);
});

it("tells the programs that aren't installed", async () => {
	const { as } = await w.session();
	const programs = ["git", "no-such-program"];

	assert.deepEqual(await as(async (runner, ctx) => runner.missing({ programs }, ctx)), ["no-such-program"]);
});

it("follows the session to another folder, while its terminals stay", async () => {
	const { as, open, move } = await w.session();
	const terminal = await open("Shell");
	await move(w.machine.orders);

	const { here } = await as(async (runner, ctx) => runner.checkouts({}, ctx));
	const place = await as(async (runner, ctx) => runner.place({ terminal }, ctx));
	assert.equal(here?.name, "orders-api");
	assert.deepEqual(place, { name: "storefront", branch: "main" });
});

it("looks on the machine Pi works on, not on the server's", async () => {
	const { as } = await w.session({ machine: await w.box(), folder: w.machine.redesign });
	const { here, more, repos } = await as(async (runner, ctx) => runner.checkouts({}, ctx));

	assert.equal(here?.branch, "checkout-redesign");
	assert.deepEqual([more.length, repos.length], [1, 2]);
});

it("gives who may not type into terminals only their view", async () => {
	const { as } = await w.session();
	const viewer = await person(w.server, { name: "Vera", in: [w.place], role: viewerRole }, context);

	await assert.rejects(
		as(async (runner, ctx) => runner.checkouts({}, ctx), viewer),
		/no such tick/,
	);
});
