// The question, what is allowed for a while and the rules on a real page, as a person meets them.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type IdOf,
	idOf,
	PI_WORKSPACE,
	ThingsList,
	until,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	SHOTS,
	targetPath,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { GuardKind } from "../contract.ts";
import { type Asked, type GuardedSession, PLUGINS, World } from "./world.ts";

const PUSH = "git fetch origin && git rebase origin/main && git push --force-with-lease origin feat/refunds";

const bash = (command: string) => ({ tool: "bash", args: { command } });

let opened: OpenedPage | undefined;
let world: World;

beforeEach(async () => {
	if (BROWSER_SKIP === false) {
		opened = await openPage({ plugins: PLUGINS, as: owner, viewport: DESKTOP }, context);
		world = await World.open(opened.server);
		await mkdir(join(world.folder, "data"));
	}
});

afterEach(async () => {
	await opened?.close(context);
});

const page = (): OpenedPage => {
	assert.ok(opened !== undefined);

	return opened;
};

async function show(session: GuardedSession): Promise<OpenedPage> {
	const pi = await page().server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	await page().open(targetPath([pi, world.home, session.id], { kind: "workspace", workspace: session.id }));

	return page();
}

/** Takes a picture once sheets and lists have faded in. */
async function shot(name: string): Promise<void> {
	const { browser } = page();
	await browser.evaluate(`new Promise((resolve) => setTimeout(resolve, 400))`);
	await browser.screenshot(join(SHOTS, `guard-${name}.png`));
}

const clean = (): void => {
	assert.deepEqual(page().browser.errors, []);
	assert.deepEqual(page().server.errors, []);
};

it("asks with the whole command, allows it for a while and takes that back", { skip: BROWSER_SKIP }, async () => {
	const session = await world.session([bash(PUSH), bash("rm -rf data")], "Rebase the branch on main and push it.");
	const { browser } = await show(session);
	await browser.wait(`document.querySelector("[data-guard-command]")`);
	assert.equal(await browser.evaluate(`document.querySelector("[data-guard-command]").textContent`), PUSH);

	assert.deepEqual(
		await browser.evaluate(`[...document.querySelectorAll("[data-guard-command] mark")].map((e) => e.textContent)`),
		["git rebase origin/main", "git push --force-with-lease"],
	);

	await shot("card");
	await press(browser, "[data-guard-deny]");
	await browser.wait(`document.activeElement === document.querySelector("[data-guard-note]")`);
	await browser.call("Input.insertText", { text: "Merge main into the branch, don't rebase it." });
	await shot("deny");
	await press(browser, "[data-guard-back]");
	await press(browser, "[data-guard-session]");
	await shot("session");
	await press(browser, "[data-guard-confirm]");

	await browser.wait(
		`document.querySelector("[data-guard-passes-chip]")?.innerText.includes("force push, Git rewrite")`,
	);

	await press(browser, "[data-guard-deny]");
	await press(browser, "[data-guard-confirm]");
	await browser.wait(`document.body.innerText.includes("Done.")`);
	await shot("after");

	await press(browser, "[data-guard-passes-chip]");
	await browser.wait(`document.querySelectorAll("[data-guard-take-back]").length === 2`);
	await shot("passes");
	await press(browser, '[data-guard-take-back="forcePush"]');
	await browser.wait(`document.querySelectorAll("[data-guard-take-back]").length === 1`);
	await press(browser, '[data-guard-take-back="gitRewrite"]');
	await browser.wait(`!document.querySelector("[data-guard-passes-chip]")`);
	clean();
});

it("asks in the Inbox", { skip: BROWSER_SKIP }, async () => {
	await world.session([bash("npm publish --access public")], "Go.", "Release 2.4");
	await world.session([bash(PUSH)], "Go.", "Refund endpoint");
	const session = await world.session([bash("rm -rf data")], "Go.", "Clean up fixtures");
	const { browser } = await show(session);
	await browser.wait(`document.querySelector("[data-guard-command]")`);

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.getAttribute("aria-label") ?? "")).click()`,
	);

	await browser.wait(`document.body.innerText.includes("Waiting for me")`);

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Recursive delete")).click()`,
	);

	await browser.wait(`document.querySelector("[data-guard-once]")`);
	await shot("inbox");
	await press(browser, "[data-guard-once]");
	await session.done();
	assert.ok(!existsSync(join(world.folder, "data")));
	clean();
});

it("asks on a phone", { skip: BROWSER_SKIP }, async () => {
	await page().browser.size(PHONE);
	await page().browser.colorScheme("dark");
	const { browser } = await show(await world.session([bash(PUSH)], "Rebase the branch on main and push it."));
	await browser.wait(`document.querySelector("[data-guard-once]")`);
	await shot("phone");
	const height = `document.querySelector("[data-guard-once]").getBoundingClientRect().height`;
	assert.ok((await browser.evaluate<number>(height)) >= 44);
	await press(browser, "[data-guard-session]");
	await shot("phone-session");
	await press(browser, "[data-guard-confirm]");
	await press(browser, "[data-guard-passes-chip]");
	await browser.wait(`document.querySelector('[role="dialog"] [data-guard-take-back-all]')`);
	await shot("phone-passes");
	clean();
});

it("changes the rules in Settings", { skip: BROWSER_SKIP }, async () => {
	const thing = await guardId();
	await world.session(Array.from({ length: 5 }, () => bash("sudo true")));

	for (let last: Asked | undefined, count = 0; count < 5; count += 1) {
		last = await world.asked(last?.request);
		await last.answer({ decision: "once" });
	}

	const { browser } = page();
	const pi = await page().server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	await page().open(targetPath([pi], { kind: "thing", workspace: pi, thing }));
	await browser.wait(`document.querySelector("[data-guard-settings]")`);

	await browser.wait(
		`document.querySelector('[data-guard-rule="administrator"]').innerText.includes("You allowed all 5 this month")`,
	);

	await press(browser, "[data-guard-try]");
	await browser.call("Input.insertText", { text: "git push origin +main" });
	await browser.wait(`document.querySelector("[data-guard-verdict]").innerText === "Asks you first: Force push"`);
	await browser.size({ ...DESKTOP, height: 1500 });
	await shot("settings");

	await press(browser, '[data-guard-rule="forcePush"] [data-guard-action="block"]');
	await browser.wait(`document.querySelector("[data-guard-verdict]").innerText === "Blocked: Force push"`);
	await press(browser, "[data-guard-add]");
	await browser.wait(`document.activeElement?.closest("[data-guard-pattern]")`);
	await browser.call("Input.insertText", { text: "terraform destroy" });
	await shot("settings-add");
	await press(browser, "[data-guard-add-confirm]");

	await browser.wait(
		`[...document.querySelectorAll("[data-guard-rule]")].at(-1).innerText.includes("terraform destroy")`,
	);

	await press(browser, "[data-guard-remove]");
	await browser.wait(`!document.querySelector("[data-guard-remove]")`);

	const { actions, custom } = await world.guard((guard) => guard.read.settings.value);
	assert.deepEqual({ actions, custom }, { actions: [{ rule: "forcePush", action: "block" }], custom: [] });
	clean();
});

it("starts a place's own rules from the ones above", { skip: BROWSER_SKIP }, async () => {
	const thing = await guardId();
	await world.guard(async ({ edit }, ctx) => edit.setAction({ rule: "sql", action: "off" }, ctx));
	const { browser } = page();
	const pi = await page().server.host.root(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx), context);
	await page().open(targetPath([pi, world.home], { kind: "thing", workspace: world.home, thing }));
	const override = `[...document.querySelectorAll("button, a")].find((e) => e.textContent.includes("Override here"))`;
	await browser.wait(override);
	await browser.evaluate(`${override}.click()`);

	await browser.wait(
		`document.querySelector('[role="dialog"] [data-guard-rule="sql"] [data-guard-action="off"][aria-pressed="true"]')`,
	);

	await shot("override");
	clean();
});

async function guardId(): Promise<IdOf<typeof GuardKind>> {
	const thing = await world.as(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: GuardKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the Guard", ctx))).rows;

		return row === undefined ? undefined : idOf(GuardKind, row);
	});

	assert.ok(thing !== undefined);

	return thing;
}

/** Clicks `selector` once it stands still: the transcript scrolls after each change of a form's height. */
async function press(browser: OpenedPage["browser"], selector: string): Promise<void> {
	await browser.wait(`document.querySelector(${JSON.stringify(selector)})`);

	await browser.evaluate(`(async () => {
		const top = () => document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect().top;
		for (let still = 0, before = top(); still < 20; before = top()) {
			await new Promise(requestAnimationFrame);
			still = before !== undefined && before === top() ? still + 1 : 0;
		}
	})()`);

	await browser.click(selector);
}
