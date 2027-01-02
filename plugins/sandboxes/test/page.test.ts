// A sandbox as a person meets it on the page: its settings, and the pane of a session that works in one.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BACKGROUND_CONTEXT as context, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	SHOTS,
	targetPath,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";
import type { Making } from "../contract.ts";
import { runnersThing, startRunner } from "./runner.ts";
import {
	endWorld,
	git,
	later,
	must,
	skip as noDocker,
	PLUGINS,
	runs,
	say,
	startAt,
	talkWith,
	type World,
	worldOn,
} from "./world.ts";

const skip = BROWSER_SKIP === false ? noDocker : BROWSER_SKIP;

let page: OpenedPage;
let w: World;

afterEach(async () => {
	if (skip === false) {
		await endWorld(w, async () => page.close(context));
	}
});

async function opened(script: readonly string[], change: Partial<Making> = {}, viewport: Viewport = DESKTOP) {
	page = await openPage(
		{ plugins: PLUGINS, as: owner, viewport, bases: "installed", ownServer: "its containers are its server's own" },
		context,
	);

	w = await worldOn(page.server, page.as, script, change);
}

const WORK = [
	"echo 'export const total = 2;' > src/basket.ts; echo 'export const cents = 100;' > src/price.ts; mkdir -p test",
	"echo 'three items' > test/rounding.test.ts; git add .; git commit -qm 'Round once'",
].join("; ");

for (const [name, viewport] of [
	["desktop", { ...DESKTOP, width: 1280, height: 800 }],
	["phone", PHONE],
] as const) {
	it(`shows what only the sandbox has and brings it back, ${name}`, { skip }, async () => {
		await opened([runs(WORK), "It's committed here in the sandbox."], {}, viewport);
		const { browser } = page;
		const session = await startAt(w, w.code);
		await say(w, session, "The basket is a cent off with three items.");
		await talkWith(w, session, "It's committed");
		const at = session as string as WorkspaceId;
		await page.open(targetPath([w.pi, w.place, at], { kind: "workspace", workspace: at }));
		await browser.wait('document.querySelector("[data-open-sandbox]") !== null');
		await shot(`chat-${name}`);
		await browser.click("[data-open-sandbox]");
		await browser.wait(shows("1 commit only the sandbox has"));
		assert.equal(await browser.evaluate('document.querySelectorAll("[data-file]").length'), 3);
		await shot(`pane-${name}`);
		await browser.click("[data-bring-back]");
		await browser.wait(shows("Nothing to bring back"));
		const branch = await browser.evaluate('document.querySelector("[data-branch]").dataset.branch');
		assert.equal(git(w.code, "show", `${String(branch)}:src/basket.ts`), "export const total = 2;");
		await shot(`brought-${name}`);
		noErrors();
	});
}

it("is set up in its settings, and tried before it is saved", { skip }, async () => {
	await opened([]);
	const { browser } = page;
	const thing = w.sandbox;
	await page.open(targetPath([w.pi], { kind: "thing", workspace: w.pi, thing }, { kind: "settings" }));
	await browser.wait('document.querySelector("[data-sandbox-settings]") !== null');
	await shot("settings");
	await browser.type('textarea[aria-label="Setup"]', "echo no such tool >&2; exit 3");
	await browser.click("[data-try]");
	await browser.wait(shows("The setup failed: no such tool"));
	await shot("settings-failed");
	await browser.evaluate(`document.querySelector('textarea[aria-label="Setup"]').select()`);
	await browser.call("Input.insertText", { text: "touch /etc/ready" });
	await browser.click("[data-try]");
	await browser.wait(shows("It works."));
	await browser.evaluate(`document.querySelector('input[aria-label="CPUs"]').select()`);
	await browser.call("Input.insertText", { text: "2" });
	await browser.wait(`!${shows("It works.")}`);
	await browser.click("[data-save]");
	await browser.wait('document.querySelector("[data-save]").disabled');
	await shot("settings-saved");
	noErrors();
});

it("lets another computer in, runs a sandbox on it, and removes it", { skip }, async () => {
	await opened([]);
	const { browser } = page;
	const thing = await runnersThing(w);
	await page.open(targetPath([w.pi], { kind: "thing", workspace: w.pi, thing }, { kind: "settings" }));
	await browser.wait('document.querySelector("[data-invite]") !== null');
	await browser.click("[data-invite]");
	await browser.wait('document.querySelector("[data-commands]") !== null');
	const commands = String(await browser.evaluate('document.querySelector("[data-commands]").innerText'));
	const address = `http://127.0.0.1:${String(page.server.port)}`;
	assert.ok(commands.includes(`curl -fsSO ${address}/x/pedroklein.sandboxes/runner.mjs`));
	const runner = await startRunner(address, "office-vm", must(/--code (\S+)/u.exec(commands)?.[1]));

	try {
		await browser.wait(shows("office-vm is connected."));
		const settings = targetPath([w.pi], { kind: "thing", workspace: w.pi, thing: w.sandbox }, { kind: "settings" });
		await page.open(settings);
		await browser.click("[data-pick-runner]");
		await browser.click('[data-runs-on="office-vm"]');
		await browser.click("[data-save]");
		await browser.wait('document.querySelector("[data-save]").disabled');
		await page.open(settings);
		await browser.wait('document.querySelector("[data-pick-runner]")?.innerText.includes("office-vm")');
		await page.open(targetPath([w.pi], { kind: "thing", workspace: w.pi, thing }, { kind: "settings" }));
		await browser.click("[data-remove]");
		await browser.wait(shows("Remove office-vm?"));
		await browser.click(`[data-confirm="remove"] button:last-of-type`);
		await browser.wait("document.querySelector('[data-runner=\"office-vm\"]') === null");
		noErrors();
	} finally {
		await runner.stop();
	}
});

it("shows what other plugins put in, and which of them fails", { skip }, async () => {
	let isDown = false;

	globalThis.containerParts = [
		{ name: "GitHub", variables: {}, update: async () => Promise.resolve() },
		{
			name: "Package registry",
			variables: {},
			update: async () =>
				isDown ? Promise.reject(new Error("registry.example.org didn't answer in 30 seconds")) : Promise.resolve(),
		},
	];

	await opened([runs("true"), "Done."]);
	globalThis.containerParts = undefined;
	const { browser } = page;
	const session = await startAt(w, w.code);
	await say(w, session, "Hi");
	await talkWith(w, session, "Done.");
	const at = session as string as WorkspaceId;
	await page.open(targetPath([w.pi, w.place, at], { kind: "workspace", workspace: at }));
	await browser.wait('document.querySelector("[data-open-sandbox]") !== null');
	await browser.click("[data-open-sandbox]");
	const said = (name: string): string => `document.querySelector('[data-part="${name}"]')?.innerText`;
	await browser.wait(`${said("Package registry")}?.includes("ready")`);
	isDown = true;
	await later(w, 0);
	await browser.wait(`${said("Package registry")}.includes("registry.example.org didn't answer in 30 seconds")`);
	assert.match(String(await browser.evaluate(said("Package registry"))), /last worked .*trying again each minute/u);
	assert.match(String(await browser.evaluate(said("GitHub"))), /ready/u);
	await shot("parts");
	noErrors();
});

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

function noErrors(): void {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}

const shot = async (name: string): Promise<unknown> => page.browser.screenshot(join(SHOTS, `sandboxes-${name}.png`));
