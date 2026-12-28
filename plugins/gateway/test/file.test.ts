import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context, until } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { ids, refused, within } from "@earendil-works/pi-roam/v1/testing";
import { HEAVY, must, world } from "./world.ts";

async function kept(t: TestContext) {
	const folder = await mkdtemp(join(tmpdir(), "gateway-file-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));
	const path = join(folder, "gateway.json");
	const w = await world(t);

	return {
		w,
		folder,
		path,
		read: async () => JSON.parse(await readFile(path, "utf8")) as unknown,
		put: async (value: unknown) => writeFile(path, JSON.stringify(value, null, "\t")),
	};
}

const BOTH = {
	order: ["first", "second"],
	aliases: { "heavy-1": { first: "first-large", second: "second-large" } },
};

it("writes a new file with the gateway as it is, then each change but the pin", async (t) => {
	const { w, path, read } = await kept(t);

	await w.gatewayAs(async (ref, ctx) => {
		const keepIn = must(ref.keepIn);
		await keepIn({ path }, ctx);
		assert.deepEqual(await read(), BOTH);

		await ref.pin({ provider: w.second.provider }, ctx);
		assert.deepEqual(await read(), BOTH);

		await ref.setProvider({ provider: w.second.provider, position: 0, resets: "utc-day", reserve: true }, ctx);
		await ref.addAlias({ alias: ids.model("light-1") }, ctx);
		await ref.setModel({ alias: ids.model("light-1"), provider: w.first.provider, model: w.first.small }, ctx);

		assert.deepEqual(await read(), {
			order: ["second", "first"],
			reserve: ["second"],
			resets: { second: "utc-day" },
			aliases: { ...BOTH.aliases, "light-1": { first: "first-small" } },
		});

		const setup = await until(ref.setup, ({ aliases }) => aliases[1]?.models.length === 1, within("the model", ctx));
		assert.equal(setup.pinned, w.second.provider);
	});
});

it("takes the settings of a file that exists, and follows its changes", async (t) => {
	const { w, path, put } = await kept(t);
	const session = await w.session();
	await put({ order: ["second", "first"], aliases: BOTH.aliases });

	await w.gatewayAs(async (ref, ctx) => {
		const keepIn = must(ref.keepIn);
		await keepIn({ path }, ctx);
		await until(ref.setup, (now) => now.providers[0]?.provider === w.second.provider, within("the order", ctx));
		assert.equal((await session.ask("Hi")).model, "second-large");

		await put(BOTH);
		await until(ref.setup, (now) => now.providers[0]?.provider === w.first.provider, within("the change", ctx));
		assert.equal((await session.ask("Hi")).model, "first-large");
	});
});

it("follows a link that is changed to point to another file", async (t) => {
	const { w, folder, path, put } = await kept(t);
	const link = join(folder, "link.json");
	const elsewhere = await mkdtemp(join(tmpdir(), "gateway-file-"));
	t.after(async () => rm(elsewhere, { recursive: true, force: true }));
	await put(BOTH);
	await symlink(path, link);

	await w.gatewayAs(async (ref, ctx) => {
		await must(ref.keepIn)({ path: link }, ctx);

		const other = join(elsewhere, "gateway.json");
		await writeFile(other, JSON.stringify({ ...BOTH, order: ["second", "first"] }));
		await rm(link);
		await symlink(other, link);
		await until(ref.setup, (now) => now.providers[0]?.provider === w.second.provider, within("the change", ctx));
	});
});

it("skips a provider nobody here has, and leaves it in the file", async (t) => {
	const { w, path, put, read } = await kept(t);

	const file = {
		order: ["first", "Groq", "second"],
		reserve: ["Groq"],
		aliases: { "heavy-1": { first: "first-large", Groq: "llama", second: "second-large" } },
	};

	await put(file);

	await w.gatewayAs(async (ref, ctx) => {
		const keepIn = must(ref.keepIn);
		await keepIn({ path }, ctx);
		const { missing } = await until(ref.file, (now) => now.path !== "", within("the file", ctx));
		assert.deepEqual(missing, ["Groq"]);

		await ref.setModel({ alias: HEAVY, provider: w.first.provider, model: w.first.small }, ctx);

		assert.deepEqual(await read(), {
			...file,
			aliases: { "heavy-1": { ...file.aliases["heavy-1"], first: "first-small" } },
		});

		assert.match(await readFile(path, "utf8"), /^\t"order"/m);
	});
});

it("uses a provider in the file once this Pi has it, and keeps it under that name when it is renamed", async (t) => {
	const { w, path, put, read } = await kept(t);
	const file = { order: ["Work", "first"], aliases: { "heavy-1": { Work: "second-large", first: "first-large" } } };

	const rename = async (name: string) =>
		w.server.host.root(
			async (ctx) => (await ctx.get(Things, {})).rename({ thing: w.second.provider, name }, ctx),
			context,
		);

	await put(file);

	await w.gatewayAs(async (ref, ctx) => {
		await must(ref.keepIn)({ path }, ctx);
		await until(ref.file, ({ missing }) => missing[0] === "Work", within("the missing one", ctx));

		await rename("Work");
		await until(ref.setup, (now) => now.providers[0]?.provider === w.second.provider, within("the provider", ctx));

		await rename("Office");
		await ref.addAlias({ alias: ids.model("light-1") }, ctx);
		assert.deepEqual(await read(), { ...file, aliases: { ...file.aliases, "light-1": {} } });
	});
});

it("keeps the last good settings while the file is broken, and doesn't write over it", async (t) => {
	const { w, path, put } = await kept(t);

	await w.gatewayAs(async (ref, ctx) => {
		const keepIn = must(ref.keepIn);
		await keepIn({ path }, ctx);
		await writeFile(path, "{ oops");
		await until(ref.file, ({ problem }) => problem !== "", within("the problem", ctx));
		assert.equal(ref.setup.value.providers.length, 2);

		await refused(ref.addAlias({ alias: ids.model("light-1") }, ctx), "invalid", "fileProblem");
		assert.equal(await readFile(path, "utf8"), "{ oops");

		await put({ ...BOTH, aliases: { "Not An Alias": {} } });
		await until(ref.file, ({ problem }) => problem.includes("Not An Alias"), within("the bad alias", ctx));

		await put(BOTH);
		await until(ref.file, ({ problem }) => problem === "", within("the repair", ctx));
	});
});

it("writes through a link, and leaves the file alone once it is let go of", async (t) => {
	const { w, folder, path, read } = await kept(t);
	const link = join(folder, "link.json");

	await w.gatewayAs(async (ref, ctx) => {
		const keepIn = must(ref.keepIn);
		await refused(keepIn({ path: "gateway.json" }, ctx), "invalid", "notAPath");
		await keepIn({ path }, ctx);
		await symlink(path, link);
		await keepIn({ path: link }, ctx);
		await ref.removeProvider({ provider: w.second.provider }, ctx);
		const alone = { order: ["first"], aliases: { "heavy-1": { first: "first-large" } } };
		assert.deepEqual(await read(), alone);

		await keepIn({ path: "" }, ctx);
		await ref.removeAlias({ alias: HEAVY }, ctx);
		assert.deepEqual(await read(), alone);
	});
});

it("keeps a path in the home folder as it was typed, so it reads the same on every Pi", async (t) => {
	const { w, folder, read } = await kept(t);
	const home = process.env["HOME"];
	process.env["HOME"] = folder;

	t.after(() => {
		process.env["HOME"] = home;
	});

	await w.gatewayAs(async (ref, ctx) => {
		await must(ref.keepIn)({ path: "~/gateway.json" }, ctx);
		await until(ref.file, ({ path }) => path === "~/gateway.json", within("the path", ctx));
		assert.deepEqual(await read(), BOTH);
	});
});
