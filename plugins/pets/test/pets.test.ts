// Pets as people and agents meet them: what a description must hold, whose pets are whose, what an agent draws, and who
// is in a session together.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	sessionOf,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ProviderId } from "@earendil-works/pi-roam/v1/providers";
import {
	ids,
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
import { type FauxResponseStep, fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { Brain, type Heard, Look, Meeting, Mine, type Visitor } from "../contract.ts";
import { framesOf } from "../src/frames.ts";
import { type Drawn, MOODS, problemsOf } from "../src/pet.ts";
import { FIRST, STARTERS } from "../src/starters.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const KITE: Drawn = {
	pet: 1,
	name: "Kite",
	about: "A kite",
	size: [10, 10],
	colours: [{ key: "r", hex: "#ff0000" }],
	gait: "float",
	parts: [{ name: "sail", at: [2, 2], rows: [".rr.", "rrrr", ".rr."] }],
};

const isSomebody = (visitors: readonly Visitor[]): boolean => visitors.length > 0;

describe("a pet's description", () => {
	it("holds for every starter, which moves in every mood", () => {
		for (const pet of STARTERS) {
			assert.deepEqual(problemsOf(pet), []);

			for (const mood of MOODS) {
				const frames = framesOf(pet, mood).map(({ pixels }) => pixels.map((colour) => colour ?? ".").join(""));
				assert.ok(new Set(frames).size > 1, `${pet.name} stands still when ${mood}`);
			}
		}
	});

	it("says where it is wrong", () => {
		const [sail] = KITE.parts;
		assert.ok(sail !== undefined);

		assert.match(
			problemsOf({ ...KITE, parts: [{ ...sail, rows: ["rx"] }] })[0] ?? "",
			/sail: no colour is named "x"/,
		);

		assert.match(problemsOf({ ...KITE, parts: [{ ...sail, box: [2, 2] }] })[0] ?? "", /sail: give exactly one/);

		assert.match(
			problemsOf({ ...KITE, parts: [{ name: "tail", at: [0, 0], box: [1, 4] }] })[0] ?? "",
			/needs its colour/,
		);

		assert.match(problemsOf({ ...KITE, colours: [{ key: "r", hex: "red" }] })[0] ?? "", /colours/);
		assert.notDeepEqual(problemsOf({ pet: 1, name: "Url", about: "", sheet: "https://example.com/a.png" }), []);
	});

	it("shows another look in a mood", () => {
		const [sail] = KITE.parts;
		assert.ok(sail !== undefined);
		const plain = { ...KITE, plain: true, parts: [{ ...sail, when: { sleep: { hidden: true } } }] };
		assert.ok(framesOf(plain, "sleep").every(({ pixels }) => pixels.every((colour) => colour === undefined)));
		assert.ok(framesOf(plain, "calm").every(({ pixels }) => pixels.includes("#ff0000")));
	});
});

describe("pets on the server", () => {
	let t: TestServer;
	let h: TestHarness;
	let ana: PagePerson;
	let ben: PagePerson;

	beforeEach(async () => {
		t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);
		h = await testHarness(t, { plugins: [ROOT] }, context);
		ana = await machineOwner(t, context);
		ben = await person(t, { name: "Ben" }, context);
	});

	afterEach(async () => {
		try {
			await h.close(context);
		} finally {
			await t.close(context);
		}
	});

	const as = async <T>(who: PagePerson, work: (ctx: Ctx) => Promise<T>): Promise<T> =>
		(await t.client(who, context)).root(work, context);

	const petsOf = async (who: PagePerson) =>
		as(who, async (ctx) => (await until((await ctx.get(Mine, {})).pets, () => true, ctx)).map(({ id }) => id));

	const keep = async (who: PagePerson, id: string, pet: Drawn = KITE) =>
		as(who, async (ctx) => (await ctx.get(Mine, {})).keep({ id, pet, place: null }, ctx));

	const lookedAt = async (who: PagePerson, id: string) =>
		as(who, async (ctx) => until((await ctx.get(Look, { id })).pet, () => true, ctx));

	const call = (tool: string, args: object): string =>
		`await tools.pedroklein__pets__hatchery__${tool}(${JSON.stringify(args)})`;

	const ran = async (code: string): Promise<string> => {
		const done = fauxAssistantMessage([fauxText("Done.")]);
		h.respond([fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }), done]);
		assert.equal((await h.ask("Draw it.", context)).status, "done");

		return h.results().at(-1)?.text ?? "";
	};

	const hear = async (text: string, more: Partial<Heard> = {}) => {
		const heard = {
			text,
			pet: { name: "Kite", about: "A kite", lines: [], memory: ['"I like green tea" (today)'], ...more.pet },
			...(more.model === undefined ? {} : { model: more.model }),
			drawing: JSON.stringify(KITE),
			tricks: ["sit"],
			others: ["Moss"],
			talk: [],
			scene: "You are on the message box.",
		};

		return h.host.root(
			async (ctx) => withTicks(await ctx.get(Brain, { session: h.session }), "send")?.hear(heard, ctx),
			context,
		);
	};

	it("belong to one person, who changes them and lets them go; others see only their look and name", async () => {
		await keep(ana, "kite");
		await keep(ana, "pip", FIRST);
		await keep(ana, "kite", { ...KITE, name: "Dragon" });
		assert.deepEqual(await petsOf(ana), ["kite", "pip"]);
		assert.deepEqual(await petsOf(ben), []);

		await assert.rejects(keep(ben, "kite"), /somebody else's/);
		await as(ben, async (ctx) => (await ctx.get(Mine, {})).letGo({ id: "kite" }, ctx));
		assert.deepEqual(await petsOf(ana), ["kite", "pip"]);

		const own = { character: "Grumpy.", nature: { sleepy: 9 }, says: { calm: ["Ana's late again."] } };
		const tricks = [{ name: "loop", steps: [{ ms: 400, turn: 360 }] }];
		await keep(ana, "kite", { ...KITE, name: "Dragon", ...own, tricks });
		assert.deepEqual(await lookedAt(ben, "kite"), { ...KITE, name: "Dragon", about: "" });

		await as(ana, async (ctx) => (await ctx.get(Mine, {})).letGo({ id: "kite" }, ctx));
		assert.deepEqual(await petsOf(ana), ["pip"]);
	});

	it("go away and come back as they were, up to eight at a time", async () => {
		const move = async (who: PagePerson, id: string, isAway: boolean) =>
			as(who, async (ctx) => (await ctx.get(Mine, {})).putAway({ id, isAway }, ctx));

		const awayOf = async (who: PagePerson) =>
			as(who, async (ctx) => until((await ctx.get(Mine, {})).away, () => true, ctx));

		await keep(ana, "kite");
		await move(ben, "kite", true);
		assert.deepEqual(await petsOf(ana), ["kite"]);

		await move(ana, "kite", true);
		await keep(ana, "kite", { ...KITE, name: "Dragon" });
		assert.deepEqual(await petsOf(ana), []);
		assert.deepEqual(await awayOf(ana), [{ id: "kite", pet: { ...KITE, name: "Dragon" }, place: null }]);

		for (const id of ["1", "2", "3", "4", "5", "6", "7", "8"]) {
			await keep(ana, id);
		}

		await assert.rejects(move(ana, "kite", false), /at most 8 pets around/);
		await move(ana, "1", true);
		await move(ana, "kite", false);
		assert.equal((await petsOf(ana))[0], "kite");

		assert.deepEqual(
			(await awayOf(ana)).map(({ id }) => id),
			["1"],
		);
	});

	it("think with the model chosen for them, where a session is offered it", async () => {
		const asked: string[] = [];
		let provider = "";
		let told = "";

		const answer: FauxResponseStep = (transcript, options, _state, model) => {
			asked.push(`${model.id} ${options?.reasoning ?? "off"}`);
			({ provider } = model);
			told = JSON.stringify(transcript);

			return fauxAssistantMessage([fauxText('{"say":"Sim.","acts":[]}')]);
		};

		const heardBy = async (by: string, model: string, thinking: "off" | "low") => {
			h.respond([answer]);
			await hear("What now?", { model: { provider: by as ProviderId, model: ids.model(model), thinking } });
		};

		h.respond([answer]);
		await hear("What now?");
		await heardBy(provider, "faux-thinking", "off");
		await heardBy(provider, "faux-thinking", "low");
		await heardBy("elsewhere", "faux-thinking", "low");
		assert.deepEqual(asked, ["faux-1 off", "faux-thinking off", "faux-thinking low", "faux-1 off"]);

		h.respond([answer]);
		const pet = { name: "Kite", about: "A kite", lines: [], character: "Grumpy before noon.", language: "French" };
		await hear("What now?", { pet });
		assert.match(told, /Grumpy before noon\..*French/);
	});

	it("are drawn by an agent, who sees what it drew", async () => {
		const guide = await ran(`const guide = ${call("guide", {})}; return guide.format + guide.examples;`);
		assert.match(guide, /"Prickle"/);

		const show = `const shown = ${call("show", { pet: KITE })};`;
		const id = await ran(`${show} image(shown.image); return "id:" + shown.id;`);
		const seen = await lookedAt(ana, /id:([\w-]+)/.exec(id)?.[1] ?? "");
		assert.equal(seen?.name, "Kite");

		assert.match(await ran(`return ${call("show", { pet: { ...KITE, outline: "z" } })}`), /no colour is named "z"/);
		assert.match(await ran(`return ${call("show", { pet: { ...KITE, parts: [] } })}`), /parts/);
	});

	it("have all looks an agent gave them in one session together, the newest last", async () => {
		const looksOf = async (id: string) =>
			as(ana, async (ctx) =>
				(await until((await ctx.get(Look, { id })).looks, () => true, ctx)).map((look) => [
					look.id,
					look.pet.about,
				]),
			);

		const draw = async (pet: Drawn) =>
			/id:([\w-]+)/.exec(await ran(`return "id:" + (${call("show", { pet })}).id;`))?.[1] ?? "";

		const first = await draw(KITE);
		assert.deepEqual(await looksOf(first), [[first, "A kite"]]);
		const other = await draw({ ...KITE, name: "Dragon" });
		const second = await draw({ ...KITE, about: "A redder kite" });

		const both = [
			[first, "A kite"],
			[second, "A redder kite"],
		];

		assert.deepEqual(await looksOf(first), both);
		assert.deepEqual(await looksOf(second), both);
		assert.deepEqual(await looksOf(other), [[other, "A kite"]]);
	});

	it("ask the model again when it takes long, and tell it where a message was cut", async () => {
		h.respond([fauxAssistantMessage([fauxText(`I renamed ${"the button and ".repeat(80)}done.`)])]);
		await h.ask("Rename it.", context);
		let asked = "";

		h.respond([
			async () => new Promise(() => undefined),
			(transcript) => {
				asked = JSON.stringify(transcript);

				return fauxAssistantMessage([fauxText('{"say":"I am back.","acts":[{"visit":"moss"}]}')]);
			},
		]);

		assert.deepEqual(await hear("Go and see Moss"), { say: "I am back.", acts: [{ visit: "moss" }] });
		assert.match(asked, /I renamed the button.*\[…\]/);
		assert.match(asked, /I like green tea/);
	});

	it("ask only once for a remark, however long that takes", async () => {
		let asked = 0;

		const answer: FauxResponseStep = async () => {
			asked += 1;
			await setTimeout(7500);

			return fauxAssistantMessage([fauxText('[{"say":"Long day."}]')]);
		};

		h.respond([answer, answer]);

		const said = await h.host.root(async (ctx) => {
			const brain = withTicks(await ctx.get(Brain, { session: h.session }), "send");

			return brain?.muse({ pet: { name: "Kite", about: "A kite", lines: [] }, scene: "" }, ctx);
		}, context);

		assert.deepEqual([said, asked], [[{ say: "Long day." }], 1]);
	});

	it("know how long something stays off when the model says it too late", async () => {
		h.respond([
			fauxAssistantMessage([fauxText('{"acts":[{"off":["sail"]},{"be":"stay","for":20},{"trick":"sit"}]}')]),
		]);

		assert.deepEqual((await hear("Tira a vela por 20 segundos"))?.acts, [
			{ off: ["sail"], for: 20 },
			{ trick: "sit" },
		]);
	});

	it("ask the model again when it wants to start work without saying which", async () => {
		const job = { do: "start", message: "Fix the cart test." };

		h.respond([
			fauxAssistantMessage([fauxText('{"job":{"do":"start"}}')]),
			fauxAssistantMessage([fauxText(JSON.stringify({ job }))]),
		]);

		assert.deepEqual(await hear("Get someone to fix the cart test"), { acts: [], job });
	});

	it("only meet in a session both may open", async () => {
		const session = sessionOf(h.workspace);

		const benSees = async () =>
			as(ben, async (ctx) =>
				until((await ctx.get(Meeting, { session, pet: "" })).visitors, isSomebody, within("Ana's pet", ctx)),
			);

		await assert.rejects(benSees());

		const [seenByAna, seenByBen] = await as(ana, async (ctx) => {
			const share = withTicks(await ctx.get(Workspace, { workspace: h.workspace }), "share");
			await share?.setRole({ party: { kind: "person", person: ben.person }, role: "viewer" }, ctx);
			const { visitors } = await ctx.get(Meeting, { session, pet: "kite" });

			return Promise.all([until(visitors, isSomebody, within("Ben's pet", ctx)), benSees()]);
		});

		assert.deepEqual([seenByAna[0]?.name, seenByAna[0]?.pet], ["Ben", ""]);
		assert.equal(seenByBen[0]?.pet, "kite");
	});
});
