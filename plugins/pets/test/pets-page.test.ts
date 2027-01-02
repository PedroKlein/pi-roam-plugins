// Pets as a person meets them in Pi.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { setTimeout } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	epochNow,
	RequestInbox,
	type Static,
	sessionOf,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { AgentConversation, ROOT_MAIN, SessionPresence } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	type OpenedPage,
	PHONE,
	person,
	SHOTS,
	testModelProvider,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { Meeting, Mine } from "../contract.ts";
import { Focusing } from "../src/focusing.ts";
import type { Drawn, Pet } from "../src/pet.ts";
import { FIRST, STARTERS } from "../src/starters.ts";
import { type Living, living } from "./living.ts";

const ADHD = fileURLToPath(new URL("../../adhd/", import.meta.url));

/** An answer the test model can't read, so its request fails. */
const BROKEN = callAnswer("codemode", { code: "return 1;" }).slice(0, -1);

/** Makes a pet talk whenever it may. */
const ALWAYS_TALKS = "Math.random = () => 0.95;";

let page: OpenedPage | undefined;

beforeEach(() => {
	page = undefined;
});

afterEach(async () => page?.close(context));

it("brings a question to the message box, where one press answers it", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, ...pi } = await at(DESKTOP);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail]")`);
	await browser.screenshot(join(SHOTS, "pets-free.png"));
	const other = await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await pi.ask(other, "Which store should login sessions use?", ["Postgres", "Redis"]);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box][data-doing=ask]")`);
	await browser.wait(`document.querySelector("[data-pet-note]")?.innerText.includes("Which store")`);
	await browser.screenshot(join(SHOTS, "pets-ask.png"));
	await press("Redis");
	await browser.wait(`document.querySelector("[data-pet=Pip]").dataset.doing === "free"`);
	assert.equal(await waiting(), 0);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("stays away while the person focuses in ADHD", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as, session } = await at(DESKTOP, undefined, [ADHD]);
	await browser.wait(`document.querySelector("[data-pet=Pip]")`);

	const focus = async (value: Static<typeof Focusing.schema>) =>
		(await server.client(as, context)).root(async (ctx) => {
			await (await ctx.get(MyPreferences, { key: Focusing.name })).set({ version: Focusing.version, value }, ctx);
		}, context);

	await focus({ todo: "login", sessions: [session], since: epochNow(), until: null });
	await browser.wait(`document.querySelector("[data-pet]") === null`);
	await focus(null);
	await browser.wait(`document.querySelector("[data-pet=Pip]")`);
	assert.deepEqual(server.errors, []);
});

it("keeps a question for later, and lists several", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP);
	const other = await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await pi.ask(other, "Which store?", ["Postgres", "Redis"]);
	await browser.wait(`document.querySelector("[data-pet-note]")?.innerText.includes("Which store?")`);
	await press("Later");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=nap] [data-pet-badge]")?.innerText === "1"`);
	assert.equal(await waiting(), 1);

	await pi.ask(other, "Drop the old table?", ["Yes", "No"]);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=nap] [data-pet-badge]")?.innerText === "2"`);
	await browser.click("[data-pet=Pip] button");
	await browser.wait(`document.querySelector("[data-pet-note]")?.innerText.includes("2 agents wait for you")`);
	await browser.screenshot(join(SHOTS, "pets-several.png"));

	await browser.evaluate(
		`[...document.querySelectorAll("[data-pet-note] li button")].find((e) => e.innerText.includes("Drop")).click()`,
	);

	await browser.wait(
		`location.pathname.includes("~inbox/") && document.body.innerText.includes("Drop the old table?", ["Yes", "No"])`,
	);

	assert.deepEqual(browser.errors, []);
});

it("sends the pet that looks after the place", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP);
	await keep(STARTERS[1], null);
	await keep(STARTERS[2], pi.setup);
	await browser.wait(`document.querySelector("[data-pet=Moss]") && document.querySelector("[data-pet=Bolt]")`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet=Pip]")`), null);

	await pi.ask(await pi.sessionIn(pi.setup, "Clean up aliases"), "Remove the 6 unused aliases?", ["Yes", "No"]);
	await browser.wait(`document.querySelector("[data-pet=Bolt][data-ground=box] [data-pet-note]")`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet=Moss]").dataset.ground`), "rail");

	await pi.ask(await pi.sessionIn(pi.shop, "Fix the cart test"), "Force push?", ["Yes", "No"]);
	await browser.wait(`document.querySelector("[data-pet=Moss][data-ground=box] [data-pet-note]")`);
	await browser.screenshot(join(SHOTS, "pets-two.png"));
	assert.deepEqual(browser.errors, []);
});

it("stays with its note while that is open", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await browser.wait(`document.querySelector("[data-pet=Pip] button")`);
	await pressSlowly("[data-pet=Pip] button");
	await browser.wait(`document.querySelector("[data-pet-note]")`);

	const stayed = await browser.evaluate(`new Promise((done) => {
		const started = Date.now();
		let settled;
		const look = setInterval(() => {
			const left = document.querySelector("[data-pet-note]")?.getBoundingClientRect().left;
			const since = Date.now() - started;
			settled ??= since > 4000 ? left : undefined;
			const hasStayed = left !== undefined && left === (settled ?? left);
			if (!hasStayed || since > 10000) {
				clearInterval(look);
				done(hasStayed);
			}
		}, 50);
	})`);

	assert.equal(stayed, true);
	assert.deepEqual(browser.errors, []);
});

it("walks and hops the whole way, also when called away halfway", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP);
	const other = await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail]")`);
	await watchLeaps();

	for (const question of ["Which store?", "Drop the old table?"]) {
		await tell("come here");
		await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail] [data-mood=walk]")`);
		await pi.ask(other, question, ["Yes", "No"]);
		await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-mood=hop]")`);
		await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-pet-note]")`);
		await press("Yes");
		await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=free]")`);
		await tell("go home");
		await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail] [data-mood=calm]")`);
	}

	assert.deepEqual(await browser.evaluate("window.leaps"), []);
	assert.deepEqual(browser.errors, []);
});

it("does what it is told", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await tell("Pip, come here please");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box][data-doing=free]")`);
	await tell("dance!");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-trick=dance] [data-mood=done]")`);
	await tell("moonwalk");
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=moonwalk] [data-mood=walk]")`);

	const way = await browser.evaluate<readonly number[]>(`new Promise((done) => setTimeout(() => {
		const pose = document.querySelector("[data-trick=moonwalk]");
		done([Number.parseFloat(pose.style.translate), Number.parseFloat(getComputedStyle(pose.querySelector("[data-mood]")).scale) || 1]);
	}, 200))`);

	const [slid = 0, looks = 0] = way;
	assert.ok(slid < 0 && looks > 0, `It slid ${String(slid)} and looked ${String(looks)}`);
	await tell("jump");
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=jump]")`);
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-mood=calm]:not([data-trick=jump] *)")`);
	await setTimeout(500);
	await browser.call("Page.reload");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box]")`);
	await tell("go home");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail]")`);
	await tell("good night");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=asleep] [data-mood=sleep]")`);
	await tell("wake up");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=free]")`);
	assert.deepEqual(browser.errors, []);
});

it("climbs the sessions list, and falls when what it sits on goes away", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP);
	await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await browser.wait(`document.querySelectorAll("[data-coding-item]").length > 3`);
	await tell("climb the sessions list");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail] [data-climbing]")`);
	await browser.screenshot(join(SHOTS, "pets-climb.png"));
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground^=ledge]:not(:has([data-climbing]))")`);

	await browser.wait(`(() => {
		const { bottom } = document.querySelector("[data-pet=Pip]").getBoundingClientRect();
		const isStill = document.querySelector("[data-pet=Pip] [data-mood=calm]") !== null;
		return isStill && Math.abs(document.querySelector("[data-coding-item]").getBoundingClientRect().top - bottom) < 2;
	})()`);

	await browser.screenshot(join(SHOTS, "pets-list.png"));

	await browser.evaluate(
		`document.querySelectorAll("[data-coding-item]").forEach((row) => { row.style.display = "none"; })`,
	);

	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail]")`);
	assert.deepEqual(browser.errors, []);
});

it("takes off its hat until it is told to put it on again", { skip: BROWSER_SKIP }, async () => {
	const miner: Drawn = {
		pet: 1,
		name: "Pip",
		about: "Digs.",
		size: [12, 14],
		colours: [
			{ key: "s", hex: "#f0b070" },
			{ key: "y", hex: "#ffe000" },
		],
		gait: "walk",
		parts: [
			{ name: "head", at: [1, 4], oval: [10, 10], colour: "s" },
			{ name: "crown", at: [3, 0], box: [6, 4], colour: "y" },
			{ name: "brim", at: [1, 4], box: [10, 1], colour: "y" },
		],
	};

	const inOtherWords = { say: "Fine.", acts: [{ off: ["brim", "crown"] }] };
	const atOnce = { say: "Fine.", acts: [{ off: ["brim", "crown"] }, { on: ["brim", "crown"] }] };
	const strange = { say: "Fine.", acts: [{ off: ["hat"] }] };

	const { browser, server, as } = await at(
		DESKTOP,
		[strange, atOnce, inOtherWords].map((answer) => JSON.stringify(answer)),
	);

	await (await server.client(as, context)).root(async (ctx) => {
		await (await ctx.get(Mine, {})).keep({ id: "miner", pet: miner, place: null }, ctx);
	}, context);

	const hasHat = async (): Promise<boolean> =>
		browser.evaluate(`(async () => {
			const sprite = document.querySelector("[data-pet=Pip] [data-mood]");
			const image = new Image();
			image.src = getComputedStyle(sprite).backgroundImage.slice(5, -2);
			await image.decode();
			const canvas = document.createElement("canvas");
			canvas.width = image.width;
			canvas.height = image.height;
			const brush = canvas.getContext("2d");
			brush.drawImage(image, 0, 0);
			const { data } = brush.getImageData(0, 0, canvas.width, canvas.height);
			return data.some((red, at) => at % 4 === 0 && red === 255 && data[at + 1] === 224 && data[at + 2] === 0);
		})()`);

	const comesTo = async (isOn: boolean) => {
		while ((await hasHat()) !== isOn) {
			await setTimeout(100);
		}
	};

	await browser.wait(`document.querySelector("[data-pet=Pip] [data-mood]")`);
	await comesTo(true);
	await tell("can you remove your hat for a while?");
	await comesTo(false);
	await setTimeout(500);
	await browser.call("Page.reload");
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-mood]")`);
	assert.equal(await hasHat(), false);
	await tell("put it back on");
	await comesTo(true);
	await tell("tira o chapéu, por favor");
	await comesTo(false);
	await setTimeout(1000);
	assert.equal(await hasHat(), false);
	await tell("put it back on");
	await comesTo(true);
	await tell("take off your hat for 2 seconds");
	await comesTo(false);
	await comesTo(true);
	assert.deepEqual(browser.errors, []);
});

it("walks along what it climbed", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP, ["Sure."]);
	await say(pi.session, "Please go through the checkout copy and tell me what reads badly. ".repeat(3));
	await browser.wait(`document.body.innerText.includes("Sure.")`);
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: ALWAYS_STROLLS });
	await browser.call("Page.reload");
	await tell("jump onto the message");
	await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 600 });
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground^=ledge] [data-mood=calm]")`);

	const first = await browser.evaluate<{ readonly ground: string; readonly left: number }>(`(() => {
		const pet = document.querySelector("[data-pet=Pip]");
		return { ground: pet.dataset.ground, left: pet.getBoundingClientRect().left };
	})()`);

	await browser.wait(`(() => {
		const pet = document.querySelector("[data-pet=Pip][data-ground=${first.ground}]");
		return pet !== null && Math.abs(pet.getBoundingClientRect().left - ${String(first.left)}) > 40;
	})()`);

	assert.deepEqual(browser.errors, []);
});

it("keeps what somebody writes to it while it walks, and until they send it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await order("come here");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail] [data-mood=walk]")`);
	await browser.call("Input.insertText", { text: "are you " });
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-mood=calm]")`);
	await browser.call("Input.insertText", { text: "there" });
	const written = `document.querySelector("[data-pet-note] input")?.value`;
	assert.equal(await browser.evaluate(written), "are you there");
	await letGo();
	await browser.wait(`document.querySelector("[data-pet-note]") === null`);
	await pressSlowly("[data-pet=Pip] button");
	await browser.wait(`${written} === "are you there"`);
	assert.deepEqual(browser.errors, []);
});

it("goes to another pet, and never stands in one", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP, ["Sure."]);
	await say(pi.session, "Please go through the checkout copy and tell me what reads badly. ".repeat(3));
	await browser.wait(`document.body.innerText.includes("Sure.")`);
	await keep(STARTERS[0], null);
	await keep(STARTERS[2], pi.setup);
	await browser.wait(`document.querySelector("[data-pet=Bolt]")`);

	const areBeside = (ground: string) => `(() => {
		const [one, other] = ["Pip", "Bolt"].map((name) => document.querySelector(\`[data-pet=\${name}][data-ground^=${ground}]\`));
		const apart = Math.abs((one?.getBoundingClientRect().left ?? 0) - (other?.getBoundingClientRect().left ?? 0));
		const isStill = document.querySelectorAll("[data-pet] [data-mood=walk]").length === 0;
		return one && other && isStill && apart > one.offsetWidth * 0.69 && apart < one.offsetWidth * 1.5;
	})()`;

	await tell("come here", "Bolt");
	await browser.wait(`document.querySelector("[data-pet=Bolt][data-ground=box] [data-mood=calm]")`);
	await tell("go and annoy Bolt");
	await browser.wait(areBeside("box"));
	await browser.wait(`document.querySelector("[data-pet=Bolt] [data-trick]")`);
	await tell("come here");
	await setTimeout(3000);
	await browser.wait(areBeside("box"));
	await tell("go home", "Bolt");
	await browser.wait(`document.querySelector("[data-pet=Bolt][data-ground=rail] [data-mood=calm]")`);
	await tell("jump onto the message", "Bolt");
	await tell("visit Bolt");
	await browser.wait(areBeside("ledge"));
	assert.deepEqual(browser.errors, []);
});

it("talks to another pet, in turn, and lets the model write that", { skip: BROWSER_SKIP }, async () => {
	const lines = [
		{ who: 0, say: "Your antenna is crooked." },
		{ who: 1, say: "It points at your tests." },
	];

	const { browser, ...pi } = await at(DESKTOP, [JSON.stringify(lines)]);
	await keep(STARTERS[0], null);
	await keep(STARTERS[2], pi.setup);
	await browser.wait(`document.querySelector("[data-pet=Bolt]")`);
	await tell("go talk to Bolt about the tests");
	await browser.wait(`document.querySelector("[data-pet=Pip]").innerText.includes("Your antenna is crooked.")`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet=Bolt]").innerText`), "");
	await browser.screenshot(join(SHOTS, "pets-talk.png"));
	await browser.wait(`document.querySelector("[data-pet=Bolt]").innerText.includes("It points at your tests.")`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet=Pip]").innerText`), "");

	await say(pi.session, "Please go through the checkout copy and tell me what reads badly. ".repeat(3));
	await tell("jump onto the message", "Bolt");
	await browser.wait(`document.querySelector("[data-pet=Bolt][data-ground^=ledge]")`);
	await tell("talk to Bolt");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground^=ledge]")?.innerText.includes("crooked")`);

	const isApart = await browser.evaluate(`(() => {
		const said = document.querySelector("[data-pet=Pip] [aria-live] p").getBoundingClientRect();
		const other = document.querySelector("[data-pet=Bolt]").getBoundingClientRect();
		return said.right <= other.left || said.left >= other.right || said.bottom <= other.top || said.top >= other.bottom;
	})()`);

	assert.equal(isApart, true);
	assert.deepEqual(browser.errors, []);
});

it("looks for company by itself, without leaving where it was told to live", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP, [JSON.stringify([{ who: 0, say: "Anything new?" }])]);
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: ALWAYS_TALKS });
	await keep(STARTERS[0], null);
	await keep(STARTERS[2], pi.setup);
	await browser.call("Page.reload");
	await browser.wait(`document.querySelector("[data-pets]")?.innerText.includes("Anything new?")`);
	assert.equal(await browser.evaluate(`document.querySelectorAll("[data-pet][data-ground=rail]").length`), 2);
	assert.deepEqual(browser.errors, []);
});

it("goes on with what it is told for as long as it is told, also after a reload", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);

	const turns = async () =>
		browser.evaluate<number>(`new Promise((done) => {
			const spots = [];
			const timer = setInterval(() => spots.push(document.querySelector("[data-pet=Pip]").getBoundingClientRect().left), 50);
			setTimeout(() => {
				clearInterval(timer);
				const ways = spots.map((at, index) => Math.sign(at - (spots[index - 1] ?? at))).filter((way) => way !== 0);
				done(ways.filter((way, index) => index > 0 && way !== ways[index - 1]).length);
			}, 4000);
		})`);

	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: ALWAYS_STROLLS });
	await browser.call("Page.reload");
	await tell("run for 10 minutes!");
	assert.ok((await turns()) >= 2);
	await setTimeout(500);
	await browser.call("Page.reload");
	await browser.wait(`document.querySelector("[data-pet=Pip]")`);
	assert.ok((await turns()) >= 2);
	await tell("stop");
	await setTimeout(1500);
	assert.ok((await turns()) <= 1);
	await tell("jump for 5 seconds, then moonwalk");
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=jump]")`);
	await setTimeout(3000);
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=jump]")`);
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=moonwalk]")`);
	assert.deepEqual(browser.errors, []);
});

it("remembers what it is told, until somebody deletes it", { skip: BROWSER_SKIP }, async () => {
	const answer = { say: "Noted, Captain.", acts: [], remember: "They want to be called Captain." };
	const { browser } = await at(DESKTOP, [JSON.stringify(answer)]);
	await keep(STARTERS[0], null);
	await tell("remember that I like green tea");
	await tell("remember that my password is hunter2");
	await browser.wait(`document.querySelector("[data-pet=Pip]").innerText.includes("I can't keep secrets.")`);
	await tell("call me Captain, will you");
	await browser.wait(`document.querySelector("[data-pet=Pip]").innerText.includes("Noted, Captain.")`);
	await setTimeout(1000);
	await browser.call("Page.reload");
	await openPets();
	await press("Settings", "[data-owned=Pip]");
	await browser.wait(`document.querySelector("[data-pet-memory] summary")?.innerText === "Pip remembers 2 things"`);
	await browser.click("[data-pet-memory] summary");

	await browser.wait(
		`document.querySelector("[data-pet-memory] ul").innerText.includes("They want to be called Captain.")`,
	);

	await browser.screenshot(join(SHOTS, "pets-memory.png"));
	await press('Forget: "I like green tea"', "[data-pet-memory]");
	await browser.wait(`document.querySelector("[data-pet-memory] summary").innerText === "Pip remembers 1 thing"`);
	assert.deepEqual(browser.errors, []);
});

it("forgets a trick when it is told to", { skip: BROWSER_SKIP }, async () => {
	await at(DESKTOP);
	assert.ok(STARTERS[0] !== undefined);
	await keep({ ...STARTERS[0], tricks: [{ name: "hat off", steps: [{ ms: 300 }] }] }, null);
	await mine((pets) => pets[0]?.tricks?.length === 1);
	await tell("forget the hat off trick");
	await mine((pets) => pets[0]?.tricks?.length === 0);
});

it("likes to be stroked", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await browser.wait(`document.querySelector("[data-pet=Pip] button")`);
	const { x, y } = await middleOf("[data-pet=Pip] button");

	for (const stroke of [0, 20, 0, 20, 0, 20, 0]) {
		await browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: x - 10 + stroke, y });
	}

	await browser.wait(`document.querySelector("[data-pet=Pip] [data-pet-hearts]")`);
	await browser.screenshot(join(SHOTS, "pets-hearts.png"));
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet-note]")`), null);
	assert.deepEqual(browser.errors, []);
});

it("asks the session's model what it doesn't understand, and learns a new trick", { skip: BROWSER_SKIP }, async () => {
	const juggle = {
		name: "juggle",
		needs: "three limes in a hat",
		wears: [{ thing: "fruit", colour: "#7bd85a", count: 3 }, { thing: "top hat" }],
		steps: [{ ms: 300, left: true, by: [6, -3] }, { ms: 300 }],
	};

	const missing = JSON.stringify({ say: "Watch this.", acts: [{ trick: "juggle" }] });
	const wrong = JSON.stringify({ acts: [], learned: { ...juggle, wears: [] } });
	const right = JSON.stringify({ say: "Behold.", acts: [{ go: "sessions" }], learned: juggle });
	const { browser } = await at(DESKTOP, [missing, wrong, `Sure:\n${right}`]);
	await browser.wait(`document.querySelector("[data-pet=Pip]")`);
	await watchLeaps();
	await tell("juggle some oranges for my demo");
	await browser.wait(`document.querySelector("[data-pet=Pip]").innerText.includes("Behold.")`);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground^=ledge] [data-trick=juggle]")`);
	// To the right, also while it looks left.
	await browser.wait(`Number.parseFloat(document.querySelector("[data-trick=juggle]").style.translate) > 0`);
	await browser.screenshot(join(SHOTS, "pets-juggle.png"));

	await mine((pets) => pets.some(({ tricks }) => tricks?.[0]?.parts?.length === 4));
	await setTimeout(1000);
	assert.deepEqual(await browser.evaluate("window.leaps"), []);

	assert.deepEqual(browser.errors, []);
});

it("takes somebody to a session and back, and shows what waits", { skip: BROWSER_SKIP }, async () => {
	const { browser, session, ...pi } = await at(DESKTOP);
	const other = await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await browser.wait(`document.body.innerText.includes("Move sessions to Postgres")`);
	await order("open the postgres session");
	await browser.wait(`location.pathname.includes(${JSON.stringify(other)})`);
	await noteSays("Here it is.");
	await browser.screenshot(join(SHOTS, "pets-there.png"));
	await press("Back to Update the checkout copy", "[data-pet-note]");
	await browser.wait(`location.pathname.includes(${JSON.stringify(session)})`);

	await order("what waits for me?");
	await noteSays("Nothing waits for you.");
	await letGo();

	await pi.ask(other, "Which store should login sessions use?", ["Postgres", "Redis"]);
	await press("Later", "[data-pet-note]");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=nap]")`);
	assert.deepEqual(browser.errors, []);
});

it("starts work only when somebody presses the button, and tells when it is done", { skip: BROWSER_SKIP }, async () => {
	const job = { do: "start", message: "The cart test fails now and then. Fix it." };
	const { browser, session } = await at(DESKTOP, [JSON.stringify({ say: "Sure.", acts: [], job })]);
	await order("get someone to fix the flaky cart test");
	await browser.wait(`document.querySelector("[data-pet-card] textarea")?.value.includes("cart test")`);
	await noteSays("New session in Shop");
	await browser.wait(`![...document.querySelectorAll("[data-pet-card] button")].some((e) => e.disabled)`);
	await browser.screenshot(join(SHOTS, "pets-start.png"));
	assert.equal(await browser.evaluate(`document.querySelectorAll("[data-coding-item]").length`), 3);

	// A press beside it doesn't lose the message.
	await browser.click("main");
	await browser.click("[data-pet-card] textarea");
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "End", code: "End", modifiers: 2 });
	await browser.call("Input.insertText", { text: " Today." });
	await press("Start", "[data-pet-card]");
	await noteSays("They're on it.");
	await browser.screenshot(join(SHOTS, "pets-sent.png"));
	assert.equal(await browser.evaluate(`location.pathname.includes(${JSON.stringify(session)})`), true);
	await letGo();
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=told] [data-pet-note]")`);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=free]")`);
	await order("what waits for me?");
	await noteSays("One thing waits for you.");
	await browser.evaluate(`document.querySelector("[data-pet-note] li button").click()`);
	await browser.wait(`document.querySelector("main")?.innerText.includes("Fix it. Today.")`);
	assert.deepEqual(browser.errors, []);
});

it("passes a message on to a session", { skip: BROWSER_SKIP }, async () => {
	const job = { do: "send", where: "postgres", message: "Keep the old table for a week." };
	const { browser, ...pi } = await at(DESKTOP, [JSON.stringify({ acts: [], job })]);
	const other = await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await browser.wait(`document.body.innerText.includes("Move sessions to Postgres")`);
	await order("tell the postgres one to keep the old table for a week");
	await browser.wait(`document.querySelector("[data-pet-card] select")?.value === ${JSON.stringify(other)}`);
	await browser.screenshot(join(SHOTS, "pets-send.png"));
	await press("Send", "[data-pet-card]");
	await noteSays("They're on it.");
	await press("Open", "[data-pet-note]");
	await browser.wait(`location.pathname.includes(${JSON.stringify(other)})`);
	await browser.wait(`document.querySelector("main")?.innerText.includes("Keep the old table for a week.")`);
	assert.deepEqual(browser.errors, []);
});

it("lets the person choose when it isn't clear which session they mean", { skip: BROWSER_SKIP }, async () => {
	const job = { do: "send", where: "checkout copy", message: "Reply with one word." };
	const { browser, ...pi } = await at(DESKTOP, [JSON.stringify({ acts: [], job })]);
	const other = await pi.sessionIn(pi.shop, "Watering roses");
	await browser.wait(`document.body.innerText.includes("Watering roses")`);
	await order("ask them to reply with one word");
	await browser.wait(`document.querySelector("[data-pet-card] select")?.value === ""`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet-card] [type=submit]").disabled`), true);
	await press("Not now", "[data-pet-card]");
	await letGo();
	await order("ask the watering session to reply with one word");
	await browser.wait(`document.querySelector("[data-pet-card] select")?.value === ${JSON.stringify(other)}`);
	assert.deepEqual(browser.errors, []);
});

it("offers to take somebody to what only they can answer", { skip: BROWSER_SKIP }, async () => {
	const job = { do: "offer", where: "checkout copy" };
	const { browser, ...pi } = await at(DESKTOP, [JSON.stringify({ say: "I said Redis!", acts: [], job })]);
	const other = await pi.sessionIn(pi.shop, "Move sessions to Postgres");
	await order("responde por mim");
	await noteSays("That has to come from you.");
	await letGo();
	await pi.ask(other, "Which store?", ["Postgres", "Redis"]);
	await noteSays("Which store?");
	// The first press looks at the question, the next one talks.
	await order("what waits for me?");
	await noteSays("One thing waits for you.");
	await browser.screenshot(join(SHOTS, "pets-waits.png"));
	await letGo();
	await pressSlowly("[data-pet=Pip] button");
	await noteSays("Redis");
	await order("responde por mim");
	await noteSays("Shall I take you there?");
	assert.equal(await waiting(), 1);
	await browser.screenshot(join(SHOTS, "pets-offer.png"));
	await press("Take me there", "[data-pet-note]");
	await browser.wait(`location.pathname.includes(${JSON.stringify(other)})`);
	assert.deepEqual(browser.errors, []);
});

it("still obeys while a model doesn't answer, and gives up on it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: losing("unicorn") });
	await browser.call("Page.reload");
	await tell("a unicorn, please");
	await tell("come here");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box]")`);
	await tell("another unicorn");
	await browser.evaluate("window.lost === 2 || Promise.reject(new Error('It was asked ' + window.lost + ' times'))");
	await pressSlowly("[data-pet=Pip] button");
	await browser.wait(`document.querySelector("[data-pet=Pip]").innerText.includes("My mind is blank")`);
	assert.deepEqual(browser.errors, []);
});

it("says what a model makes of the work, once something happened", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP, [
		"I renamed the button.",
		JSON.stringify([{ say: "They renamed a button. Bold.", feels: "happy" }]),
	]);

	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: ALWAYS_TALKS });
	await browser.call("Page.reload");
	await browser.call("Emulation.setFocusEmulationEnabled", { enabled: true });
	await say(pi.session, "Rename the button.");
	await browser.wait(`document.querySelector("[data-pet=Pip]")?.innerText.includes("They renamed a button.")`);

	// A reload is nothing new, so it asks no model.
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: losing("pets.brain") });
	await browser.call("Page.reload");
	await browser.wait(`document.querySelector("[data-pet=Pip]")`);
	await setTimeout(7000);
	assert.equal(await browser.evaluate("window.lost"), 0);
	assert.deepEqual(browser.errors, []);
});

it("cheers when the agent answers, and sighs when it fails", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP, ["I renamed the button.", BROKEN]);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=free]")`);
	await say(pi.session, "Rename the button.");
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=cheer]")`);
	await say(pi.session, "And now?");
	await browser.wait(`document.querySelector("[data-pet=Pip] [data-trick=sigh]")`);
	assert.deepEqual(browser.errors, []);
});

it("answers a press on its way, and goes on afterwards", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await tell("come here");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail] [data-mood=walk]")`);
	await pressSlowly("[data-pet=Pip] button");
	await browser.wait(`document.querySelector("[data-pet-note]")`);
	await letGo();
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-mood=calm]")`);
	assert.deepEqual(browser.errors, []);
});

it("gets out of the way of what somebody may press", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await tell("come here");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box] [data-mood=calm]")`);

	const isCovered = `(() => {
		const { left, top, width, height } = document.querySelector("#there").getBoundingClientRect();
		return document.elementFromPoint(left + width / 2, top + height / 2).closest("[data-pet]") !== null;
	})()`;

	const cover = `{
		const { left, top, width } = document.querySelector("[data-pet=Pip]").getBoundingClientRect();
		const button = document.createElement("button");
		button.id = "there";
		button.style = "position:fixed;height:24px;left:" + left + "px;top:" + (top + 45) + "px;width:" + width + "px";
		document.body.prepend(button);
	}`;

	await browser.evaluate(cover);
	assert.equal(await browser.evaluate(isCovered), true);
	await browser.wait(`!${isCovered}`);
	await browser.evaluate(`document.querySelector("#there").remove()`);
	await tell("go home");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=rail] [data-mood=calm]")`);
	await browser.evaluate(cover);
	assert.equal(await browser.evaluate(isCovered), true);
	await browser.wait(`!${isCovered}`);
	assert.deepEqual(browser.errors, []);
});

it("stays where a hand puts it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	const pet = `document.querySelector("[data-pet=Pip]")`;
	await browser.wait(`document.querySelector("[contenteditable=true]") && ${pet}?.querySelector("button")`);
	await setTimeout(500);
	const middle = `(({ left, top, width, height }) => ({ x: left + width / 2, y: top + height * 0.7 }))(${pet}.getBoundingClientRect())`;
	const from = await browser.evaluate<{ x: number; y: number }>(middle);

	const mouse = async (type: string, x: number, y: number) =>
		browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 1, clickCount: 1 });

	await mouse("mousePressed", from.x, from.y);

	for (const share of [0.1, 0.4, 0.7, 1]) {
		await mouse("mouseMoved", from.x + (700 - from.x) * share, from.y + (300 - from.y) * share);
	}

	await browser.wait(`${pet}.getBoundingClientRect().bottom < 400`);
	await browser.screenshot(join(SHOTS, "pets-carried.png"));
	await mouse("mouseReleased", 700, 300);
	await browser.wait(`${pet}.dataset.ground === "box" && ${pet}.getBoundingClientRect().bottom > 500`);
	assert.ok(Math.abs((await browser.evaluate<{ x: number }>(middle)).x - 700) < 3);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet-note]")`), null);

	await setTimeout(500);
	await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: "Math.random = () => 0;" });
	await browser.call("Page.reload");
	await browser.wait(`${pet}?.dataset.ground === "box" && Math.abs(${middle}.x - 700) < 3`);
	assert.deepEqual(browser.errors, []);
});

it("says from the sidebar that a run failed", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(DESKTOP, [BROKEN]);
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=free]")`);
	const other = await pi.sessionIn(pi.shop, "Clean up shell aliases");
	await say(other, "Clean up.");
	await browser.wait(`document.querySelector("[data-pet=Pip][data-doing=told][data-ground=rail] [data-pet-note]")`);
	await browser.wait(`document.querySelector("[data-pet-note]").innerText.includes("Clean up shell aliases")`);
	await browser.screenshot(join(SHOTS, "pets-failed.png"));
	assert.deepEqual(browser.errors, []);
});

it("only comes out for a question on a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser, ...pi } = await at(PHONE);
	await browser.wait(`document.querySelector("[data-pets]") && document.querySelector('[contenteditable="true"]')`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet]")`), null);
	await pi.ask(await pi.sessionIn(pi.shop, "Move sessions"), "Which store?", ["Postgres", "Redis"]);
	await browser.wait(`document.querySelector("[data-pet-note]")?.innerText.includes("Which store?")`);
	await browser.screenshot(join(SHOTS, "pets-phone.png"));
	assert.deepEqual(browser.errors, []);
});

it("keeps, shares, places and lets go of pets on their page", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await openPets();
	await browser.wait(`document.querySelector("[data-owned=Pip]")`);
	await press("Brew", "[data-pets-page]");
	await browser.wait(`document.querySelector("[data-pet-preview=Brew]")`);
	await browser.screenshot(join(SHOTS, "pets-page.png"));
	await browser.click("[data-pet-keep]");
	await browser.wait(`document.querySelector("[data-owned=Brew]") && !document.querySelector("[data-owned=Pip]")`);

	await browser.type("[data-pet-paste]", JSON.stringify({ ...STARTERS[3], name: "Wisp" }));
	await browser.wait(`document.querySelector("[data-pet-preview=Wisp]")`);
	await browser.click("[data-pet-keep]");
	await browser.wait(`document.querySelector("[data-owned=Wisp]")?.innerText.includes("only keeps you company")`);
	await press("Settings", "[data-owned=Brew]");
	await press("Let go for good", "[data-pet-settings]");
	await press("Yes, Brew is gone for good", "[data-pet-settings]");
	await browser.wait(`document.querySelector("[data-owned=Wisp]") && !document.querySelector("[data-owned=Brew]")`);

	await browser.evaluate(`document.querySelector("[data-pet-paste]").select()`);
	await browser.call("Input.insertText", { text: "hello" });
	await browser.wait(`document.querySelector("[data-pets-page]").innerText.includes("There is no pet in it")`);
	assert.deepEqual(browser.errors, []);
});

it("puts a pet away with all it is, and brings it back", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await openPets();
	await press("Put away", "[data-owned=Pip]");
	await browser.wait(`document.querySelector("[data-pets-away] [data-owned=Pip]")`);
	await browser.wait(`!document.querySelector("[data-pet]")`);
	await browser.wait(`document.querySelector("[data-pets-page]").innerText.includes("Nobody is here")`);
	await browser.screenshot(join(SHOTS, "pets-away.png"));
	await press("Bring back", "[data-owned=Pip]");
	await browser.wait(`document.querySelector("[data-pet=Pip]") && !document.querySelector("[data-pets-away]")`);
	assert.deepEqual(browser.errors, []);
});

it("lets somebody set up one pet, and leaves the others as they are", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as } = await at(DESKTOP);
	const trick = { name: "whistle", says: "Fweet!", steps: [{ ms: 1500, mood: "done" as const }] };

	await (await server.client(as, context)).root(async (ctx) => {
		const pets = await ctx.get(Mine, {});
		await pets.keep({ id: "one", pet: { ...FIRST, name: "Bolt", tricks: [trick] }, place: null }, ctx);
		await pets.keep({ id: "two", pet: FIRST, place: here.setup }, ctx);
	}, context);

	await openPets();
	await press("Settings", "[data-owned=Bolt]");
	await browser.wait(`document.querySelector("[data-pet-settings=Bolt]")`);
	await browser.type("[data-pet-settings] textarea", "Grumpy before noon.");
	await mine((pets) => pets[0]?.character === "Grumpy before noon.");
	await browser.type("[data-pet-settings] input", "y");
	await choose("Questions", "Off");
	await choose("Size", "Large");
	await choose("Where it lives", "The message box");
	await press("Rename whistle", "[data-pet-settings]");
	await browser.type("[data-trick-row=whistle] input", "d");
	await browser.enter();

	const [bolt] = await mine((pets) => pets[0]?.tricks?.[0]?.name === "whistled");
	assert.equal(bolt?.name, "Bolty");
	assert.equal(bolt.character, "Grumpy before noon.");
	await press("Try whistled", "[data-pet-settings]");
	await browser.wait(`document.querySelector("[data-pet-settings] [data-trick=whistled]")`);
	await browser.wait(`!document.querySelector("[data-pet-settings] [data-trick=whistled]")`);
	await press("Forget whistled", "[data-pet-settings]");
	await mine((pets) => pets[0]?.tricks?.length === 0);

	await browser.wait(`document.querySelector("[data-pet=Bolty]")?.dataset.goal === "box"`);

	const wide = async (pet: string) =>
		browser.evaluate<number>(`document.querySelector("[data-pet=${pet}]").offsetWidth`);

	assert.equal(await wide("Bolty"), ((await wide("Pip")) * 4) / 3);

	await press("Close");
	await here.ask(await here.sessionIn(here.shop, "Shop work"), "Red or blue?", ["Red", "Blue"]);
	await here.ask(await here.sessionIn(here.setup, "Setup work"), "Vim or Zed?", ["Vim", "Zed"]);
	await noteSays("Vim or Zed?");
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet=Bolty]").dataset.doing`), "free");
	assert.deepEqual(browser.errors, []);
});

it("offers models on the home page too", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, as } = await at(DESKTOP);
	const pi = await server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	await testModelProvider(server, { workspace: pi, by: as, name: "Everywhere" }, context);
	await here.open("/?app=pi.coding.app");
	await openPets();
	await press("Settings", "[data-owned=Pip]");
	await choose("To draw it", "One I choose");
	await chooseModel("faux-thinking");
	assert.deepEqual(browser.errors, []);
});

it("uses the models chosen for a pet", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await openPets();
	await press("Settings", "[data-owned=Pip]");
	await choose("To talk and play", "One I choose");
	await chooseModel("faux-thinking");
	await browser.screenshot(join(SHOTS, "pets-settings.png"));
	await press("‹ All pets");
	await browser.wait(`document.querySelector("[data-owned=Pip]").innerText.includes("faux-thinking")`);

	await press("Settings", "[data-owned=Pip]");
	await choose("To talk and play", "The session's own model");
	await choose("To draw it", "One I choose");
	await chooseModel("faux-thinking");
	await press("Change its look", "[data-pet-settings]");
	await browser.type("[data-pet-settings] [data-pet-describe]", "a hat");
	await browser.click("[data-pet-settings] [data-pet-hatch]");

	await browser.wait(
		`!document.querySelector("[data-pet-settings]") && document.body.innerText.includes("faux-thinking")`,
	);

	assert.deepEqual(browser.errors, []);
});

it("says nothing by itself when it is to be silent, not even with a trick", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	const [pip] = STARTERS;
	assert.ok(pip !== undefined);
	// Such a pet plays its own trick when chance is always this high.
	const nature = { lively: 10, curious: 0, friendly: 0, sleepy: 0 };
	const player = { ...pip, nature, tricks: [{ name: "beep", says: "Beep!", steps: [{ ms: 600 }] }] };
	await keep(player, null);
	await keep({ ...player, name: "Hush" }, here.setup);
	await openPets();
	await press("Settings", "[data-owned=Hush]");
	await choose("How much it talks", "Silent");
	await press("Close");
	await letGo();

	await browser.evaluate(`{
		Math.random = () => 0.9;
		window.did = new Set();
		setInterval(() => {
			for (const pet of document.querySelectorAll("[data-pet]")) {
				const isPlaying = pet.querySelector("[data-trick=beep]") !== null;
				if (isPlaying) window.did.add(pet.dataset.pet + (pet.innerText.includes("Beep!") ? " beeps" : " plays"));
			}
		}, 50);
	}`);

	await browser.wait(`window.did.has("Pip beeps") && window.did.has("Hush plays")`);
	assert.equal(await browser.evaluate(`window.did.has("Hush beeps")`), false);
	assert.deepEqual(browser.errors, []);
});

it("sleeps in its quiet hours, until somebody wakes it", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await openPets();
	await press("Settings", "[data-owned=Pip]");
	await browser.wait(`document.querySelector("[data-pet-quiet=from]")`);

	const set = async (which: string, hours: number) =>
		browser.evaluate(`{
			const input = document.querySelector("[data-pet-quiet=${which}]");
			const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
			set.call(input, String((new Date().getHours() + ${String(hours + 24)}) % 24).padStart(2, "0") + ":00");
			input.dispatchEvent(new Event("input", { bubbles: true }));
		}`);

	await set("from", -1);
	await set("to", 3);
	await browser.wait(`document.querySelector("[data-pet=Pip]").dataset.doing === "asleep"`);
	await press("Close");
	await here.ask(await here.sessionIn(here.shop, "Shop work"), "Red or blue?", ["Red", "Blue"]);
	assert.equal(await waiting(), 1);
	assert.equal(await browser.evaluate(`document.querySelector("[data-pet=Pip]").dataset.doing`), "asleep");
	await order("wake up");
	await noteSays("Red or blue?");
	assert.deepEqual(browser.errors, []);
});

it("takes a Codex pet from its two files, and copies one to share", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await openPets();

	await browser.evaluate(`(async () => {
		const canvas = Object.assign(document.createElement("canvas"), { width: 1536, height: 1872 });
		const brush = canvas.getContext("2d");
		brush.fillStyle = "#7048e8";
		[6, 8, 8, 4, 5, 8, 6, 6, 6].forEach((count, row) => {
			for (let column = 0; column < count; column++) brush.fillRect(column * 192 + 60, row * 208 + 60 + column * 4, 72, 90);
		});
		const picture = await new Promise((done) => canvas.toBlob(done, "image/webp"));
		const facts = { id: "blocky", displayName: "Blocky", description: "A block.", spritesheetPath: "spritesheet.webp" };
		const files = new DataTransfer();
		files.items.add(new File([JSON.stringify(facts)], "pet.json", { type: "application/json" }));
		files.items.add(new File([picture], "spritesheet.webp", { type: "image/webp" }));
		const input = document.querySelector("[data-pet-file]");
		input.files = files.files;
		input.dispatchEvent(new Event("change", { bubbles: true }));
	})()`);

	await browser.wait(`document.querySelector("[data-pet-preview=Blocky]")`);
	await browser.screenshot(join(SHOTS, "pets-codex.png"));
	await browser.click("[data-pet-keep]");
	await browser.wait(`document.querySelector("[data-owned=Blocky]")`);
	const [blocky] = await mine();
	assert.ok(blocky !== undefined && "sheet" in blocky);
	assert.deepEqual(blocky.frames, [6, 8, 8, 4, 5, 8, 6, 6, 6]);
	assert.equal(blocky.about, "A block.");

	await browser.evaluate(`navigator.clipboard.writeText = async (text) => { window.copied = text; }`);
	await press("Settings", "[data-owned=Blocky]");
	await press("Copy Blocky to share", "[data-pet-settings]");
	await browser.wait("window.copied");
	assert.deepEqual(await browser.evaluate(`JSON.parse(window.copied)`), blocky);
	assert.deepEqual(browser.errors, []);
});

it("hatches a pet from a description", { skip: BROWSER_SKIP }, async () => {
	const kite: Drawn = {
		pet: 1,
		name: "Kite",
		about: "A kite who fears trees.",
		size: [15, 15],
		colours: [
			{ key: "r", hex: "#d64550" },
			{ key: "k", hex: "#2b2233" },
		],
		outline: "k",
		gait: "float",
		parts: [
			{ name: "sail", at: [2, 0], oval: [11, 13], colour: "r" },
			{ name: "eye", at: [5, 5], mirror: true, moves: "blink", rows: ["k", "k"] },
		],
	};

	const code = `const shown = await tools.pedroklein__pets__hatchery__show(${JSON.stringify({ pet: kite })}); image(shown.image);`;
	const { browser } = await at(DESKTOP, [callAnswer("codemode", { code }), "Kite is on the card."]);
	await openPets();
	await browser.type("[data-pet-describe]", "a kite who fears trees");
	await browser.click("[data-pet-hatch]");
	await browser.wait(`document.querySelector("[data-pet-preview=Kite]")`);
	await browser.screenshot(join(SHOTS, "pets-hatched.png"));
	await browser.click("[data-pet-keep]");
	await browser.wait(`document.querySelector("[data-pet=Kite]")`);
	assert.deepEqual(browser.errors, []);
});

it("goes to the session that draws, also from the page Pi starts with", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await at(DESKTOP);
	await here.open("/?app=pi.home.app&modal=pedroklein.pets.pets");
	await browser.type("[data-pet-describe]", "a kite who fears trees");
	await browser.click("[data-pet-hatch]");
	await browser.wait(`document.querySelector("[data-composer-field]")`);
	await browser.wait(`document.body.innerText.includes("Draw me a pet: a kite who fears trees")`);
	assert.deepEqual(browser.errors, []);
});

it("shows one card for a pet that an agent draws again, with its earlier looks", { skip: BROWSER_SKIP }, async () => {
	const show = (about: string) =>
		callAnswer("codemode", {
			code: `await tools.pedroklein__pets__hatchery__show(${JSON.stringify({ pet: { ...FIRST, name: "Rusty", about } })});`,
		});

	const { browser } = await at(DESKTOP, [show("One."), show("Two."), show("Three."), "Rusty is on the card."]);
	await say(here.session, "Draw me a rusty cat.");
	const reads = `document.querySelector("[data-pet-preview]")?.innerText`;
	await browser.wait(`${reads}?.includes("Three.") && ${reads}.includes("Look 3 of 3")`);
	await browser.wait(`document.querySelectorAll("[data-pet-preview]").length === 1`);
	await browser.screenshot(join(SHOTS, "pets-looks.png"));
	await browser.click('[aria-label="Earlier look"]');
	await browser.wait(`${reads}.includes("Two.") && ${reads}.includes("Look 2 of 3")`);
	await browser.click("[data-pet-keep]");
	await mine((pets) => pets.length === 1 && pets[0]?.about === "Two.");
	assert.deepEqual(browser.errors, []);
});

it("puts a changed pet in the place of the old one, beside others", { skip: BROWSER_SKIP }, async () => {
	const changed = { ...FIRST, about: "Changed." };
	const code = `const shown = await tools.pedroklein__pets__hatchery__show(${JSON.stringify({ pet: changed })}); image(shown.image);`;
	const { browser, server, as } = await at(DESKTOP, [callAnswer("codemode", { code }), "Here."]);

	await (await server.client(as, context)).root(async (ctx) => {
		const pets = await ctx.get(Mine, {});
		await pets.keep({ id: "one", pet: { ...FIRST, name: "Bolt" }, place: null }, ctx);
		await pets.keep({ id: "two", pet: FIRST, place: null }, ctx);
	}, context);

	await openPets();
	await browser.type("[data-pet-describe]", "change him");
	await browser.click("[data-pet-hatch]");
	await browser.click("[data-pet-replace]");
	await mine((pets) => pets.length === 2 && pets[1]?.about === "Changed.");
	assert.deepEqual(browser.errors, []);
});

it("greets the pets of others in the same session", { skip: BROWSER_SKIP }, async () => {
	const { browser, server, session } = await at(DESKTOP);
	const ben = await person(server, { name: "Ben" }, context);

	await (await server.client(here.as, context)).root(async (ctx) => {
		const share = withTicks(await ctx.get(Workspace, { workspace: session }), "share");
		await share?.setRole({ party: { kind: "person", person: ben.person }, role: "viewer" }, ctx);
	}, context);

	await (await server.client(ben, context)).root(async (ctx) => {
		const [bolt] = STARTERS.slice(2);
		assert.ok(bolt !== undefined);
		await (await ctx.get(Mine, {})).keep({ id: "bens", pet: bolt, place: null }, ctx);
		const presence = await ctx.get(SessionPresence, { session });
		const { visitors } = await ctx.get(Meeting, { session, pet: "bens" });
		await until(presence.count, (count) => count === 2, within("both", ctx));
		await until(visitors, ([first]) => first !== undefined, within("the owner's pet", ctx));
		await browser.wait(`document.querySelector("[data-visitor=Bolt]")?.innerText.includes("Bolt · Ben")`);
		await browser.wait(`document.querySelector("[data-pet=Pip][data-ground=box][data-doing=meet]")`);
		await browser.screenshot(join(SHOTS, "pets-meet.png"));
	}, context);

	await browser.wait(`!document.querySelector("[data-visitor]")`);
	assert.deepEqual(browser.errors, []);
});

let here: Living;

/** Whatever a pet comes up with, it is a stroll. */
const ALWAYS_STROLLS = "Math.random = () => 0.35;";

/** What is sent with `word` in it never arrives, so nothing answers it. */
const losing = (word: string) => `{
	const send = WebSocket.prototype.send;
	window.lost = 0;
	WebSocket.prototype.send = function (data) {
		if ((typeof data === "string" ? data : new TextDecoder().decode(data)).includes(${JSON.stringify(word)})) {
			window.lost += 1;
		} else {
			send.call(this, data);
		}
	};
}`;

async function at(...how: Parameters<typeof living>): Promise<Living> {
	here = await living(...how);
	page = here;

	return here;
}

async function press(label: string, inside = "body"): Promise<void> {
	const found = `[...document.querySelectorAll(${JSON.stringify(`${inside} button, ${inside} a`)})].find((e) => e.checkVisibility() && (e.innerText.trim() === ${JSON.stringify(label)} || e.ariaLabel === ${JSON.stringify(label)}))`;
	await here.browser.wait(found);
	await here.browser.evaluate(`${found}.click()`);
}

/** Picks `option` in the row called `label` of a pet's settings. */
async function choose(label: string, option: string): Promise<void> {
	const { browser } = here;
	const row = `[...document.querySelectorAll("[data-pet-settings] button")].find((e) => e.innerText.startsWith(${JSON.stringify(label)}))`;
	await browser.wait(row);
	await browser.evaluate(`${row}.scrollIntoView({ block: "center" })`);
	await browser.evaluate(`${row}.click()`);
	const found = `[...document.querySelectorAll('[role^=menuitem], [role=option]')].find((e) => e.checkVisibility() && e.innerText.trim() === ${JSON.stringify(option)})`;
	await browser.wait(found);
	await browser.evaluate(`${found}.click()`);
	await browser.wait(`${row}.innerText.includes(${JSON.stringify(option)})`);
}

/** Picks a model in the list of the row that asks for one. */
async function chooseModel(model: string): Promise<void> {
	const { browser } = here;
	await browser.click("[data-pet-settings] [data-providers-picker=pick]");
	const found = `[...document.querySelectorAll("[role=option], [role^=menuitem]")].find((e) => e.checkVisibility() && e.innerText.includes(${JSON.stringify(model)}))`;
	await browser.wait(found);
	await browser.evaluate(`${found}.click()`);
	await browser.wait(`document.querySelector("[data-pet-settings]").innerText.includes(${JSON.stringify(model)})`);
}

/** Presses the pet and tells it something. */
async function tell(text: string, pet = "Pip"): Promise<void> {
	await order(text, pet);
	await letGo();
}

/** As `tell`, with its chat left open. */
async function order(text: string, pet = "Pip"): Promise<void> {
	const { browser } = here;
	await browser.wait(`document.querySelector("[data-pet=${pet}] button")`);
	await pressSlowly(`[data-pet=${pet}] button`);
	await browser.wait(`document.activeElement?.closest("[data-pet-note]")`);
	await browser.call("Input.insertText", { text });
	await browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", text: "\r" });
	await browser.wait(`(document.querySelector("[data-pet-note] input")?.value ?? "") === ""`);
}

async function noteSays(text: string): Promise<void> {
	await here.browser.wait(`document.querySelector("[data-pet-note]")?.innerText.includes(${JSON.stringify(text)})`);
}

/** Closes the pet's chat and takes the pointer away. */
async function letGo(): Promise<void> {
	await here.browser.call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1000, y: 100 });
	await here.browser.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
}

/** Notes in `window.leaps` each time the pet moves further than it can between two frames. */
async function watchLeaps(): Promise<void> {
	await here.browser.evaluate(`{
		let before;
		window.leaps = [];
		const look = () => {
			const pet = document.querySelector("[data-pet=Pip]");
			const { left, bottom } = pet.getBoundingClientRect();
			const now = { at: performance.now(), left, bottom };
			const moved = before && Math.hypot(now.left - before.left, now.bottom - before.bottom);
			if (before && moved > 20 + (now.at - before.at)) {
				window.leaps.push({ moved: Math.round(moved), ms: Math.round(now.at - before.at), doing: pet.dataset.doing });
			}
			before = now;
			requestAnimationFrame(look);
		};
		look();
	}`);
}

async function middleOf(selector: string): Promise<{ x: number; y: number }> {
	return here.browser.evaluate(`(() => {
		const { left, top, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
		return { x: left + width / 2, y: top + height * 0.7 };
	})()`);
}

/** A press as long as a hand's, on what may change under it. */
async function pressSlowly(selector: string): Promise<void> {
	const { x, y } = await middleOf(selector);

	const where = { x, y, button: "left", clickCount: 1 };
	await here.browser.call("Input.dispatchMouseEvent", { type: "mousePressed", ...where });
	await setTimeout(150);
	await here.browser.call("Input.dispatchMouseEvent", { type: "mouseReleased", ...where });
}

async function waiting(): Promise<number> {
	return (await here.server.client(here.as, context)).root(
		async (ctx) => (await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx)).rows.length,
		context,
	);
}

async function openPets(): Promise<void> {
	await here.browser.wait(`document.querySelector("[data-pet=Pip]")`);
	await here.browser.click("[data-pet=Pip] button");
	await press("Pets", "[data-pet-note]");
	await here.browser.wait(`document.querySelector("[data-pets-page]")`);
}

async function mine(isIt: (pets: readonly Pet[]) => boolean = () => true): Promise<readonly Pet[]> {
	return (await here.server.client(here.as, context)).root(async (ctx) => {
		const { pets } = await ctx.get(Mine, {});
		const known = await until(pets, (now) => isIt(now.map(({ pet }) => pet)), within("the pets", ctx));

		return known.map(({ pet }) => pet);
	}, context);
}

async function keep(pet: Drawn | undefined, place: WorkspaceId | null): Promise<void> {
	assert.ok(pet !== undefined);

	await (await here.server.client(here.as, context)).root(
		async (ctx) => (await ctx.get(Mine, {})).keep({ id: uuidv7(), pet, place }, ctx),
		context,
	);
}

async function say(workspace: WorkspaceId, text: string): Promise<void> {
	await (await here.server.client(here.as, context)).root(async (ctx) => {
		const chat = await ctx.get(AgentConversation, { session: sessionOf(workspace), conversation: ROOT_MAIN });
		await withTicks(chat, "send")?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
	}, context);
}
