// The box over any app, with a stand-in for the Mac app that draws it.
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { until } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { Mac, OpensWith } from "../contract.ts";
import { type FakeMac, fakeMac } from "./fake-mac.ts";
import { as, atDesk, isUnread, must, newWorld, sentNow, type World } from "./world.ts";

describe("the box on a Mac", () => {
	let mac: FakeMac;
	let w: World;

	before(async () => {
		mac = await fakeMac();
		w = await newWorld();
	});

	after(async () => {
		await w.close();
		await mac.close();
	});

	it("registers the shortcut from the settings, and follows them", async () => {
		assert.deepEqual((await mac.told("config")).shortcut, { code: 49, modifiers: 0xa00 });

		await as(w, w.owner, async (ctx) => {
			const mine = await ctx.get(MyPreferences, { key: OpensWith.name });
			const value = { code: "KeyJ", control: true, option: false, shift: false, command: true };
			await mine.set({ version: 1, value }, ctx);
		});

		await mac.told("config", ({ shortcut }) => shortcut?.code === 38 && shortcut.modifiers === 0x1100);
	});

	it("offers the places, finds one, sends there and opens it in Pi", async () => {
		await mac.says({ kind: "opened" });
		const places = await mac.told("places");

		assert.deepEqual(
			places.filter(({ first }) => first).map(({ name }) => name),
			["My setup", "Shop", "Temporary"],
		);

		await mac.says({ kind: "typed", text: "Fix the build of my-tools" });
		const found = await mac.told("found");
		const [option] = found.options;
		assert.equal(found.sure, true);
		assert.equal(option?.name, "My setup");
		assert.equal(option.detail, "my-tools");
		assert.equal(option.why, "You named my-tools");

		await mac.says({ kind: "send", id: "one", text: found.text, to: option.key });
		const sent = await mac.told("sent", ({ id, state }) => id === "one" && state === "sent");
		assert.equal(sent.place?.name, "My setup");
		assert.equal(sent.fresh, true);

		await mac.says({ kind: "open", id: "one" });
		const session = must((await sentNow(w))[0]?.session);

		await as(w, w.owner, async (ctx) => {
			const { now } = await ctx.get(Mac, {});
			const { opened } = await until(now, (each) => each.opened !== null, ctx);
			assert.equal(opened?.session, session);
		});

		assert.match(await mac.opened(), /com\.earendil\.pi-roam/);
	});

	it("shows a temporary session's answers, and gives the words back", async () => {
		await mac.says({ kind: "send", id: "two", text: "What is a monad?", to: '{"kind":"temporary"}' });
		const { ends } = await mac.told("sent", ({ id, state }) => id === "two" && state === "sent");
		assert.match(ends, /^Deleted tomorrow at \d\d:\d\d, unless you keep it$/);
		assert.equal((await mac.told("answer", ({ id }) => id === "two")).text, "It is done.");
		const home = await atDesk(w, async (desk, ctx) => desk.home({}, ctx));
		const session = must((await sentNow(w)).find(({ id }) => id === "two")?.session);
		assert.equal(await isUnread(w, home, session), false);

		await mac.says({ kind: "undo", id: "two" });
		assert.equal((await mac.told("undone")).text, "What is a monad?");
	});

	it("asks which place is meant, and says why something wasn't sent", async () => {
		w.finds = () => ({ place: 1, sure: false, why: "It has one", other: 2, otherWhy: "So has this" });
		await mac.says({ kind: "send", id: "three", text: "Update the readme" });
		const { options } = await mac.told("sent", ({ id, state }) => id === "three" && state === "asks");

		assert.deepEqual(
			options.map(({ why }) => why),
			["It has one", "So has this"],
		);

		await mac.says({ kind: "move", id: "three", to: must(options[1]).key });
		const sent = await mac.told("sent", ({ id, state }) => id === "three" && state === "sent");
		assert.equal(sent.place?.name, "Shop");

		await mac.says({ kind: "send", id: "four", text: "Hello", to: '{"kind":"nowhere"}' });
		await mac.told("sent", ({ id, state }) => id === "four" && state === "failed");
	});

	it("turns speech into text for a page, and says why it can't", async () => {
		await as(w, w.owner, async (ctx) => {
			const remote = await ctx.get(Mac, {});
			const said = remote.talk({ id: "page" }, ctx);
			await mac.told("talk", (id) => id === "page");
			await mac.says({ kind: "heard", id: "page", text: "Look at", live: " the" });
			await remote.hush({ id: "page" }, ctx);
			await mac.told("hush", (id) => id === "page");
			await mac.says({ kind: "ended", id: "page", text: "Look at the backup" });
			assert.equal(await said, "Look at the backup");

			const refused = assert.rejects(remote.talk({ id: "again" }, ctx), /may not use the microphone/);
			await mac.told("talk", (id) => id === "again");
			await mac.says({ kind: "ended", id: "again", text: "", error: "It may not use the microphone." });
			await refused;
		});
	});
});
