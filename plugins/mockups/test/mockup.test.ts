// A mockup as the agent and people work on it, on a real server and a real session's worker with a scripted model: what
// is drawn, what the agent hears and when, what each role may do, and what stays.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type EpochMs,
	idOf,
	type PiRoamPrincipal,
	participant,
	RequestInbox,
	ThingsList,
	until,
	viewer,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import {
	builtInPlugin,
	owner as machineOwner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { MentionExpanders } from "@earendil-works/pi-roam/v1/worker/mentions";
import { makeAbove, onlyLook } from "../../../testing/above.ts";
import { CommentsMention, Talk } from "../artifacts/contract.ts";
import { type MockupId, MockupKind } from "../contract.ts";

const ARTIFACTS = fileURLToPath(new URL("../../artifacts/", import.meta.url));
const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** Pi Roam's own, which reads the mentions of a message to the agent. */
const MENTIONS = builtInPlugin("mentions");
const PART = { name: "Book button", path: "button:nth-of-type(1)", text: "Book" };
const SPOT = { x: 0.5, y: 0.9 };
const THREE_WAYS = "Three ways";

let t: TestServer;
let h: TestHarness;
let owner: PagePerson;

beforeEach(async () => {
	t = await testServer({ plugins: [ARTIFACTS, ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	h = await testHarness(t, { plugins: [ARTIFACTS, ROOT, MENTIONS] }, context);
	owner = await machineOwner(t, context);
});

afterEach(async () => {
	try {
		await h.close(context);
	} finally {
		await t.close(context);
	}
});

describe("looks", () => {
	it("draws with the session's design system, and changes with it", async () => {
		await run(system("make", { name: "Trail look", from: "phone" }));
		await make();
		assert.match(await run(call("look", {})), /# Trail look/u);

		await run(
			system("write", {
				tokens: [{ name: "main", label: "Main", value: "#aa3311", kind: "colour" }],
				remove: ["Button"],
			}),
		);

		const look = await run(call("look", {}));
		assert.match(look, /--main #aa3311/u);
		assert.doesNotMatch(look, /^- Button:/mu);
	});

	it("keeps what was tried on a mockup to that mockup", async () => {
		await run(system("make", { name: "Trail look", from: "work" }));
		await run(call("make", { title: "Hut booking", values: [{ name: "main", value: "#0b6b50" }] }));
		assert.match(await run(call("look", {})), /--main #0b6b50 \(tried here/u);
		assert.doesNotMatch(await run(system("read", {})), /#0b6b50 \(tried/u);
		assert.match(await refused(call("style", { values: [{ name: "mian", value: "red" }] })), /no token "mian"/u);
	});
});

describe("drawing", () => {
	it("puts screens in their page and section, in the order asked for", async () => {
		await make();
		await run(screen("list", { section: THREE_WAYS, option: "A" }));
		await run(screen("map", { section: THREE_WAYS, option: "B" }));
		await run(screen("dates", { section: THREE_WAYS, option: "C", before: "map" }));
		await run(screen("pay", { page: "Later" }));

		const { pages, screens } = await now(owner);

		assert.deepEqual(
			pages.map(({ title }) => title),
			["Page 1", "Later"],
		);

		assert.deepEqual(
			screens.map(({ id }) => id),
			["list", "dates", "map", "pay"],
		);

		assert.equal(screens.at(-1)?.page, pages[1]?.id);
	});

	it("changes a screen with edits, and refuses one that doesn't fit exactly once", async () => {
		await make();
		await run(screen("pay", { html: "<p>Pay</p><p>Now</p>" }));
		await run(call("screen", { screen: "pay", edits: [{ old: "Pay", new: "Pay €76" }] }));
		assert.equal(await run(call("source", { screen: "pay" })), "<p>Pay €76</p><p>Now</p>");
		assert.equal(await run(call("source", { screen: "pay", version: 1 })), "<p>Pay</p><p>Now</p>");

		assert.match(
			await refused(call("screen", { screen: "pay", edits: [{ old: "<p>", new: "" }] })),
			/stands 2 times/,
		);

		assert.match(await refused(call("screen", { screen: "pay", edits: [{ old: "Gone", new: "" }] })), /isn't there/);
		assert.match(await refused(call("screen", { screen: "new" })), /needs a `title`/);
	});

	it("shows an agent all that its tools say, and waits until it read how to draw", async () => {
		const api = await run('return await api("pedroklein__mockups__mockup");');
		assert.match(api, /For a new subject: 1\. `make`/u);
		assert.match(api, /mockup__parts\(args:/u);
		assert.doesNotMatch(api, /…/u, "Pi Roam cuts what is longer than 6,000 characters");

		assert.match(
			await run('return await api("pedroklein__artifacts__system");'),
			/`read\(\{ how: true \}\)` says how/u,
		);

		await run(call("make", { title: "Hut booking" }));
		assert.match(await refused(screen("pay")), /Not drawn\. First read .*mockup__look\(\{\}\)/u);
		assert.match(await run(call("look", {})), /# Drawing well[\s\S]*## Good screens/u);
		assert.doesNotMatch(await run(call("look", {})), /# Drawing well/u);
		await run(screen("pay"));
		assert.match(await refused(screen("card", { look: "roam" })), /mockup__parts\(\{\}\)/u);
		assert.match(await run(call("parts", {})), /# Drawing for Pi Roam/u);
		await run(screen("card", { look: "roam" }));
	});

	it("answers what is wrong with a drawing", async () => {
		await make();

		const wrong = async (code: string) =>
			run(code.replace("await", "const drawn = await").concat(" return drawn.wrong.join();"));

		assert.equal(await wrong(screen("fine", { html: '<p><i data-icon="calendar"></i>Fine</p>' })), "");

		assert.match(
			await wrong(screen("odd", { html: '<i data-icon="calender-x"></i>' })),
			/there is no icon "calender-x"/u,
		);

		assert.match(await wrong(screen("odd", { height: 500, html: undefined })), /there is no icon "calender-x"/u);

		await run(call("parts", {}));

		assert.match(
			await wrong(
				screen("card", { look: "roam", html: "<ui-chip>A</ui-chip><ui-table.header>B</ui-table.header>" }),
			),
			/^there is no part <ui-table\.header>; there is ui-table\.root/u,
		);
	});

	it("isn't said to be under way for ever when the agent never draws", async (test) => {
		await make();
		await run(screen("map"));
		const ended: (() => void)[] = [];
		const wait = globalThis.setTimeout;

		const timer = test.mock.method(globalThis, "setTimeout", ((end: () => void, ms?: number) => {
			if (ms === 5 * 60_000) {
				ended.push(end);
			}

			return wait(end, ms);
		}) as typeof wait);

		const busy = async () => (await now(owner)).busy.map((each) => each.screen);
		await run(call("start", { screens: ["map"] }));
		timer.mock.restore();
		assert.deepEqual(await busy(), ["map"]);

		for (const end of ended) {
			end();
		}

		assert.deepEqual(await busy(), []);
	});

	it("leaves the option's letter out of its title", async () => {
		await make();
		await run(screen("a", { option: "A", title: "A · By person" }));
		await run(screen("b", { option: "B", title: "Option B: By time" }));
		await run(screen("c", { option: "C", title: "Can wait - later" }));
		const { screens } = await now(owner);

		assert.deepEqual(
			screens.map(({ title }) => title),
			["By person", "By time", "Can wait - later"],
		);
	});

	it("says there is no mockup yet when the session has none", async () => {
		assert.match(await refused(screen("pay")), /no mockup yet/);
	});

	it("lists what is on it, and Pi Roam's parts", async () => {
		await make();
		await run(screen("pay", { section: "Then" }));
		await run(call("note", { screen: "pay", text: "A guess." }));

		assert.match(
			await run(call("read", {})),
			/"Hut booking", round 1\nPage "Page 1"\n {2}"Then"\n {4}pay: Pay, 390x844/u,
		);

		assert.match(await run(call("read", {})), /by Pi: A guess\./);
		assert.match(await run(call("parts", {})), /ui-notice \(/);
		assert.match(await run(call("parts", {})), /Icons: .*Archive, .*Warning$/);
		assert.match(await run(call("parts", { parts: ["ui-button"] })), /hierarchy: .*primary/);
		assert.match(await refused(call("parts", { parts: ["ui-lamp"] })), /No such parts: ui-lamp/);
	});
});

describe("a round", () => {
	it("isn't over while the agent draws its first screens", async () => {
		h.respond([
			calls(call("make", { title: "Hut booking" })),
			calls(call("look", {})),
			calls(`${screen("list")} ${screen("map")}`),
			calls(screen("dates")),
			says("Done."),
		]);

		await h.ask("Draw it.", context);
		const { round, screens } = await now(owner);
		assert.deepEqual([round, ...screens.map(({ madeRound }) => madeRound)], [1, 1, 1, 1]);
	});

	it("starts with the first drawing after people wrote, and keeps what was there before", async () => {
		await make();
		await run(screen("map"));
		assert.equal((await now(owner)).round, 1);
		await run(`${screen("map", { html: "<p>Two</p>" })} ${call("screen", { screen: "map", html: "<p>Three</p>" })}`);

		const { round, screens } = await now(owner);
		assert.equal(round, 2);
		assert.deepEqual([screens[0]?.version, screens[0]?.earlier, screens[0]?.madeRound], [3, 1, 1]);
	});
});

describe("comments", () => {
	it("wait until they are sent, and then come with a message, not in the prompt", async () => {
		await make();
		await run(screen("map", { option: "B" }));
		const ana = await participantNamed("Ana");

		await said(ana, async (talk, ctx) => {
			await talk.comment({ id: "c1", ...on("map"), text: "Say what it costs" }, ctx);
			await talk.comment({ id: "c2", ...on("map"), text: "And when" }, ctx);
		});

		const before = await promptAfter();
		assert.doesNotMatch(before ?? "", /c1|what it costs/);
		assert.equal((await now(owner)).comments[0]?.heard, false);

		const first = await bring("c1");
		assert.match(first, /Comment c1 on the part "Book button" of map \(B\):\nAna: Say what it costs/);
		assert.doesNotMatch(first, /And when/);
		assert.equal(await promptAfter(), before);
		assert.match(await run(call("read", {})), /Comment c1 (?!.*not sent).*\nComment c2 .*not sent to you yet/);
		await run(call("reply", { comment: "c1", text: "Done." }));

		await said(ana, async (talk, ctx) => talk.reply({ comment: "c1", text: "With the euro sign" }, ctx));
		const both = await bring("c1", "c2", "gone");
		assert.match(both, /Ana: Say what it costs\nyou: Done\.\nAna: With the euro sign\nComment c2 .*\nAna: And when$/);
		assert.match(await bring("c1", "c2"), /^Nothing new/);
	});

	it("keep unsent words unsent when the agent answers earlier ones", async () => {
		await make();
		await run(screen("map"));
		await said(owner, async (talk, ctx) => talk.comment({ id: "c1", ...on("map"), text: "Bigger" }, ctx));
		await bring("c1");
		await said(owner, async (talk, ctx) => talk.reply({ comment: "c1", text: "And bold" }, ctx));
		await run(call("reply", { comment: "c1", text: "Bigger now." }));
		assert.equal((await now(owner)).comments[0]?.heard, false);
		assert.match(await bring("c1"), /And bold/);
	});

	it("stay small to look at and to send however long their thread is", async () => {
		await make();
		await run(screen("map"));
		const long = "word ".repeat(700);

		await said(owner, async (talk, ctx) => {
			await talk.comment({ id: "c1", ...on("map"), text: `Start ${long}` }, ctx);

			for (let each = 2; each <= 200; each += 1) {
				await talk.reply({ comment: "c1", text: `Message ${String(each)} ${long}` }, ctx);
			}

			await assert.rejects(talk.reply({ comment: "c1", text: "One more" }, ctx), /full: it holds 200 messages/);

			const some = await withTicks(talk, "read")?.thread({ comment: "c1", last: 10 }, ctx);
			assert.deepEqual([some?.earlier, some?.last.length], [189, 10]);
			assert.match(some?.last.at(-1)?.text ?? "", /^Message 200 /);
			const all = await withTicks(talk, "read")?.thread({ comment: "c1", last: 200 }, ctx);
			assert.ok(JSON.stringify(all).length < 300_000);
			assert.ok((all?.earlier ?? 0) > 100);
		});

		const [line] = (await now(owner)).comments;
		assert.equal(line?.count, 200);
		assert.ok(JSON.stringify(line).length < 2000);
		const sent = await bring("c1");
		assert.match(sent, /Start word[\s\S]*\(187 earlier replies left out; .*read[\s\S]*Message 200 /);
		assert.ok(sent.length < 50_000);
		assert.match(await run(call("read", { comment: "c1", last: 1 })), /198 earlier replies left out/);
		assert.match(await run(call("read", {})), /Comment c1 on Book button of map: .*: Start .* \(199 replies\)/);
	});

	it("go with their screen", async () => {
		await make();
		await run(screen("map"));

		await said(owner, async (talk, ctx) => {
			await talk.comment({ id: "c1", ...on("map"), text: "Hm" }, ctx);
		});

		await as(owner, async (ref, ctx) => ref.pick({ page: "p", section: "s", screen: "map" }, ctx));

		await run(call("remove", { screen: "map" }));
		const { comments, picks, screens } = await now(owner);
		assert.deepEqual([comments, picks, screens], [[], [], []]);
	});

	it("come again once their words were changed", async () => {
		await make();
		await run(screen("map"));

		await said(owner, async (talk, ctx) => {
			await talk.comment({ id: "c1", ...on("map"), text: "Bigger" }, ctx);
			await talk.reply({ comment: "c1", text: "And bold" }, ctx);
		});

		await bring("c1");
		const { first, last } = await threadOf("c1");
		assert.ok(last.at > first.at);
		await said(owner, async (talk, ctx) => talk.change({ comment: "c1", at: first.at, text: "Smaller" }, ctx));
		const [line] = (await now(owner)).comments;
		assert.deepEqual([line?.first.text, line?.last.text, line?.heard], ["Smaller", "And bold", false]);
		assert.ok(line?.edited);
		assert.match(await bring("c1"), / \(edited\): Smaller\n[^\n(]*: And bold$/);
	});

	it("are changed only by who wrote them, and removed by them or who may change the mockup", async () => {
		await make();
		await run(screen("map"));
		const [ana, ben] = await Promise.all([participantNamed("Ana"), participantNamed("Ben")]);
		await said(ana, async (talk, ctx) => talk.comment({ id: "c1", ...on("map"), text: "Bigger" }, ctx));
		await said(ben, async (talk, ctx) => talk.reply({ comment: "c1", text: "No" }, ctx));
		const { first, last } = await threadOf("c1");
		const start = { comment: "c1", at: first.at };
		const reply = { comment: "c1", at: last.at };
		const onlyOwn = /Only who wrote this/;

		await assert.rejects(
			said(owner, async (talk, ctx) => talk.change({ ...start, text: "Hm" }, ctx)),
			onlyOwn,
		);

		await assert.rejects(
			said(ana, async (talk, ctx) => talk.takeBack(reply, ctx)),
			onlyOwn,
		);

		await assert.rejects(
			said(ana, async (talk, ctx) => talk.takeBack(start, ctx)),
			/Others replied/,
		);

		await said(ben, async (talk, ctx) => talk.takeBack(reply, ctx));

		await assert.rejects(
			said(ben, async (talk, ctx) => talk.takeBack(reply, ctx)),
			/removed meanwhile/,
		);

		assert.equal((await now(owner)).comments[0]?.count, 1);
		await said(ana, async (talk, ctx) => talk.takeBack(start, ctx));
		assert.deepEqual((await now(owner)).comments, []);

		await said(ana, async (talk, ctx) => talk.comment({ id: "c2", ...on("map"), text: "Bigger" }, ctx));
		await said(ben, async (talk, ctx) => talk.reply({ comment: "c2", text: "No" }, ctx));
		const again = await threadOf("c2");
		assert.equal(await removes(ana, "c2", again.first.at), false);
		assert.equal(await removes(owner, "c2", again.first.at), true);
		assert.deepEqual((await now(owner)).comments, []);
	});

	it("are answered again once a reply the agent hasn't heard is removed", async () => {
		await make();
		await run(screen("map"));
		await said(owner, async (talk, ctx) => talk.comment({ id: "c1", ...on("map"), text: "Bigger" }, ctx));
		await bring("c1");
		await run(call("reply", { comment: "c1", text: "Done." }));
		await said(owner, async (talk, ctx) => talk.reply({ comment: "c1", text: "Hm" }, ctx));
		assert.equal((await now(owner)).comments[0]?.heard, false);
		const { last } = await threadOf("c1");
		await said(owner, async (talk, ctx) => talk.takeBack({ comment: "c1", at: last.at }, ctx));
		const [line] = (await now(owner)).comments;
		assert.deepEqual([line?.last.text, line?.heard], ["Done.", true]);
	});

	it("of the agent stand on a part that is there", async () => {
		await make();
		await run(screen("pay", { html: '<input data-name="Card number">' }));
		assert.match(await refused(call("ask", { screen: "pay", part: "Name", text: "Needed?" })), /No part of "pay"/);
		await run(call("ask", { screen: "pay", part: "Card number", text: "Needed?" }));
		const [comment] = (await now(owner)).comments;
		assert.deepEqual([comment?.part.name, comment?.first.by.name], ["Card number", "Pi"]);
	});
});

describe("a question to someone in a comment", () => {
	it("reaches their Inbox, and is over once they answer in the thread", async () => {
		const { ana, ask } = await asking();
		assert.deepEqual(await inboxOf(ana), [ask]);
		assert.deepEqual(await inboxOf(owner), []);

		assert.deepEqual(
			(await now(ana)).comments[0]?.asks.map(({ name }) => name),
			["Ana"],
		);

		await said(ana, async (talk, ctx) => talk.reply({ comment: "c1", text: "Two weeks" }, ctx));
		assert.deepEqual((await now(ana)).comments[0]?.asks, []);
		assert.deepEqual(await inboxOf(ana), []);
	});

	it("is taken back by the one who asked", async () => {
		const { ana } = await asking();
		await said(owner, async (talk, ctx) => talk.stopWaiting({ comment: "c1" }, ctx));
		assert.deepEqual((await now(owner)).comments[0]?.asks, []);
		assert.deepEqual(await inboxOf(ana), []);
	});

	it("is over when the comment is resolved", async () => {
		const { ana } = await asking();
		await said(owner, async (talk, ctx) => talk.resolve({ comment: "c1", resolved: true }, ctx));
		assert.deepEqual((await now(owner)).comments[0]?.asks, []);
		assert.deepEqual(await inboxOf(ana), []);
	});

	it("is over when the words that ask are removed", async () => {
		const { ana } = await asking();
		const { first } = await threadOf("c1");
		await said(owner, async (talk, ctx) => talk.takeBack({ comment: "c1", at: first.at }, ctx));
		assert.deepEqual((await now(owner)).comments, []);
		assert.deepEqual(await inboxOf(ana), []);
	});

	it("is over when the reply that asks is removed, and stays with another reply gone", async () => {
		await make();
		await run(screen("map"));
		const ana = await participantNamed("Ana");
		const asks = [{ person: ana.person, name: "Ana" }];

		await said(owner, async (talk, ctx) => {
			await talk.comment({ id: "c1", ...on("map"), text: "Bigger" }, ctx);
			await talk.reply({ comment: "c1", text: "@Ana how big?", asks }, ctx);
			await talk.reply({ comment: "c1", text: "And bold" }, ctx);
		});

		const { last: bold } = await threadOf("c1");
		await said(owner, async (talk, ctx) => talk.takeBack({ comment: "c1", at: bold.at }, ctx));
		assert.deepEqual(await inboxOf(ana), ["@Ana how big?"]);
		const { last: ask } = await threadOf("c1");
		await said(owner, async (talk, ctx) => talk.takeBack({ comment: "c1", at: ask.at }, ctx));
		assert.deepEqual((await now(owner)).comments[0]?.asks, []);
		assert.deepEqual(await inboxOf(ana), []);
	});

	it("is refused, with its comment, for someone who may only look", async () => {
		await make();
		await run(screen("map"));
		const vic = await person(t, { name: "Vic", in: [h.workspace], role: viewer }, context);

		await assert.rejects(
			said(owner, async (talk, ctx) =>
				talk.comment({ id: "c1", ...on("map"), text: "@Vic?", asks: [{ person: vic.person, name: "Vic" }] }, ctx),
			),
		);

		assert.deepEqual((await now(owner)).comments, []);
	});
});

describe("a mockup above the session, as on its workstream", () => {
	it("is read, drawn on and answered by the session's agent", async () => {
		const mockup = await makeAbove(t, h, MockupKind);
		await run(call("look", {}));
		await run(screen("map", { mockup }));
		await run(call("screen", { screen: "map", edits: [{ old: "One", new: "Two" }], mockup }));
		await run(call("note", { screen: "map", text: "Search is left out.", mockup }));
		await run(call("style", { style: "phone", mockup }));
		assert.match(await run(call("source", { screen: "map", mockup })), /Two/u);
		assert.match(await run(call("read", { mockup })), /map: Map.*version 2[\s\S]*Search is left out/u);

		await said(owner, async (talk, ctx) => talk.comment({ id: "c1", ...on("map"), text: "Bigger.", asks: [] }, ctx));
		assert.match(await bring("c1"), /Bigger\./u);
		await run(call("reply", { comment: "c1", text: "Made it bigger.", mockup }));
		assert.match(await run(call("read", { comment: "c1", mockup })), /Bigger\.[\s\S]*you: Made it bigger\./u);
	});

	it("isn't drawn on by default once the session has its own", async () => {
		await make();
		const mockup = await makeAbove(t, h, MockupKind);
		await run(screen("map"));
		assert.doesNotMatch(await run(call("read", { mockup })), /map/u);
		assert.match(await run(call("read", {})), /map/u);
	});

	it("is only read by agents who may only look", async () => {
		const mockup = await makeAbove(t, h, MockupKind);
		await run(call("look", {}));
		await run(screen("map", { mockup }));
		await onlyLook(t, h);
		assert.match(await run(call("read", { mockup })), /map/u);
		assert.match(await run(call("source", { screen: "map", mockup })), /One/u);
		assert.match(await refused(screen("map", { mockup, html: "<p>Two</p>" })), /but not edit it/u);
	});

	it("is still drawn on only by people who are Editors", async () => {
		await makeAbove(t, h, MockupKind);
		assert.deepEqual([await gives(await participantNamed("Ana")), await gives(owner)], ["join", "edit"]);
	});
});

describe("several people", () => {
	it("each keep one pick in a section, and the agent hears who picked what", async () => {
		await make();
		await run(screen("list", { section: THREE_WAYS, option: "A" }));
		await run(screen("map", { section: THREE_WAYS, option: "B" }));
		const ana = await participantNamed("Ana");
		const ben = await participantNamed("Ben");

		const choose = async (who: PagePerson, id: string) =>
			as(who, async (ref, ctx) => ref.pick({ page: "p", section: THREE_WAYS, screen: id }, ctx));

		await choose(ben, "list");
		await Promise.all([choose(ben, "map"), choose(ana, "map")]);
		assert.equal((await now(ana)).picks.length, 2);
		assert.match((await promptAfter()) ?? "", /picked in "Three ways": map \(B\), by (Ben, Ana|Ana, Ben)/);
	});

	it("change two notes at once without losing either", async () => {
		await make();
		await run(screen("map"));
		const ana = await participantNamed("Ana");
		const ben = await participantNamed("Ben");
		const note = { page: "p", section: "s", text: "Here" };
		await as(ben, async (ref, ctx) => ref.note({ id: "n1", ...note }, ctx));
		await as(ana, async (ref, ctx) => ref.note({ id: "n2", ...note }, ctx));

		await Promise.all([
			as(ben, async (ref, ctx) => ref.note({ id: "n2", spot: { x: 5, y: 6 } }, ctx)),
			as(ana, async (ref, ctx) => ref.note({ id: "n2", text: "There" }, ctx)),
		]);

		const { notes } = await now(owner);

		assert.deepEqual(
			notes.map(({ text, spot, by }) => [text, spot, by.name]),
			[
				["Here", undefined, "Ben"],
				["There", { x: 5, y: 6 }, "Ana"],
			],
		);
	});

	it("may look as viewers, take part as participants, and draw as editors", async () => {
		await make();
		const vic = await person(t, { name: "Vic", in: [h.workspace], role: viewer }, context);
		const ana = await participantNamed("Ana");
		assert.deepEqual([await gives(vic), await gives(ana), await gives(owner)], ["read", "join", "edit"]);
	});
});

type Asked = Record<string, unknown>;

function on(id: string) {
	return { on: id, part: PART, spot: SPOT };
}

function call(tool: string, args: Asked): string {
	return `return await tools.pedroklein__mockups__mockup__${tool}(${JSON.stringify(args)});`;
}

function system(tool: string, args: Asked): string {
	return `return await tools.pedroklein__artifacts__system__${tool}(${JSON.stringify(args)});`;
}

function screen(id: string, more: Asked = {}): string {
	const title = id.replace(/^./u, (first) => first.toUpperCase());

	return `await tools.pedroklein__mockups__mockup__screen(${JSON.stringify({ screen: id, title, html: "<p>One</p>", ...more })});`;
}

async function participantNamed(name: string): Promise<PagePerson> {
	return person(t, { name, in: [h.workspace], role: participant }, context);
}

async function make(): Promise<void> {
	await run(call("make", { title: "Hut booking" }));
	await run(call("look", {}));
}

function says(text: string) {
	return fauxAssistantMessage([fauxText(text)]);
}

function calls(code: string) {
	return fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" });
}

/** The agent runs `code` in a turn of its own; what the script gave back. */
async function run(code: string): Promise<string> {
	h.respond([calls(`return "<<" + await (async () => { ${code} })() + ">>";`), says("Done.")]);
	assert.equal((await h.ask("Go on.", context)).status, "done");
	const text = h.results().at(-1)?.text ?? "";
	const given = /<<(.*)>>/su.exec(text)?.[1];
	assert.ok(given !== undefined, text);

	return given;
}

async function refused(code: string): Promise<string> {
	return run(`try { await (async () => { ${code} })(); } catch (error) { return error.message; } return "taken";`);
}

/** The mockups' section of the next request's prompt. */
async function promptAfter(): Promise<string | undefined> {
	h.respond([says("ok")]);
	assert.equal((await h.ask("Hi.", context)).status, "done");

	return h.sections().get("pedroklein-mockups");
}

/** What the agent reads of `comments` with the message that brings them. */
async function bring(...comments: string[]): Promise<string> {
	return h.host.root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: MockupKind.name, from: "" });
		const row = (await until(list, (each) => each.rows.length > 0, within("the mockup's row", ctx))).rows.at(-1);
		const mockup = row === undefined ? undefined : idOf(MockupKind, row);
		const expander = (await h.host.registry(MentionExpanders, ctx)).value.get(CommentsMention.name)?.value;
		assert.ok(mockup && expander);
		const budget = { bytes: 50_000, lines: 2000, images: 1 };
		const subject = { workspace: h.workspace, artifact: mockup, kind: MockupKind.name, comments };
		const at = {} as Parameters<typeof expander.worker.expand>[1];
		const read = await expander.worker.expand(subject, at, budget, ctx);
		assert.equal(read.kind, "expanded");

		return read.content[0]?.type === "text" ? read.content[0].text : "";
	}, context);
}

/** A comment by the owner that asks Ana. */
async function asking(): Promise<{ readonly ana: PagePerson; readonly ask: string }> {
	await make();
	await run(screen("map"));
	const ana = await participantNamed("Ana");
	const ask = "@Ana how long do we keep it?";

	await said(owner, async (talk, ctx) =>
		talk.comment({ id: "c1", ...on("map"), text: ask, asks: [{ person: ana.person, name: "Ana" }] }, ctx),
	);

	return { ana, ask };
}

async function inboxOf(who: PagePerson): Promise<string[]> {
	return (await t.client(who, context)).root(async (ctx) => {
		const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);

		return rows.map(({ input }) => (input as { text: string }).text);
	}, context);
}

async function mockupIn(ctx: Ctx<PiRoamPrincipal>): Promise<MockupId> {
	const { list } = await ctx.get(ThingsList, { workspace: h.workspace, kind: MockupKind.name, from: "" });
	const { rows } = await until(list, (each) => each.rows.length > 0, within("the mockup's row", ctx));
	const row = rows.at(-1);
	const thing: MockupId | undefined = row === undefined ? undefined : idOf(MockupKind, row);
	assert.ok(thing);

	return thing;
}

async function mockupAs(ctx: Ctx<PiRoamPrincipal>) {
	return ctx.get(MockupKind.contract, { workspace: h.workspace, thing: await mockupIn(ctx) });
}

async function talkAs(ctx: Ctx<PiRoamPrincipal>) {
	return ctx.get(Talk, { workspace: h.workspace, artifact: await mockupIn(ctx) });
}

type Joined = NonNullable<ReturnType<typeof joinOf>>;

function joinOf(ref: Awaited<ReturnType<typeof mockupAs>>) {
	return withTicks(ref, "join");
}

async function as<T>(who: PagePerson, act: (ref: Joined, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(async (ctx) => {
		const ref = joinOf(await mockupAs(ctx));
		assert.ok(ref);

		return act(ref, ctx);
	}, context);
}

type Talking = NonNullable<ReturnType<typeof talkingOf>>;

function talkingOf(talk: Awaited<ReturnType<typeof talkAs>>) {
	return withTicks(talk, "join");
}

/** What `who` says on the mockup. */
async function said<T>(who: PagePerson, act: (talk: Talking, ctx: Ctx<PiRoamPrincipal>) => Promise<T>): Promise<T> {
	return (await t.client(who, context)).root(async (ctx) => {
		const talk = talkingOf(await talkAs(ctx));
		assert.ok(talk);

		return act(talk, ctx);
	}, context);
}

/** How a thread begins and ends. */
async function threadOf(id: string) {
	const line = (await now(owner)).comments.find((each) => each.id === id);
	assert.ok(line);

	return line;
}

/** Whether `who` may remove what others said, and did. */
async function removes(who: PagePerson, comment: string, at: EpochMs): Promise<boolean> {
	return (await t.client(who, context)).root(async (ctx) => {
		const talk = withTicks(await talkAs(ctx), "edit");
		await talk?.remove({ comment, at }, ctx);

		return talk !== undefined;
	}, context);
}

async function now(who: PagePerson) {
	return (await t.client(who, context)).root(async (ctx) => {
		const ref = withTicks(await mockupAs(ctx), "read");
		const talk = withTicks(await talkAs(ctx), "read");
		assert.ok(ref && talk);

		return {
			round: ref.round.value,
			pages: ref.pages.value,
			screens: ref.screens.value,
			notes: ref.notes.value,
			comments: talk.comments.value,
			picks: ref.picks.value,
			busy: ref.busy.value,
		};
	}, context);
}

async function gives(who: PagePerson): Promise<string | undefined> {
	return (await t.client(who, context)).root(async (ctx) => {
		const ref = await mockupAs(ctx);

		return (["edit", "join", "read"] as const).find((tick) => withTicks(ref, tick) !== undefined);
	}, context);
}
