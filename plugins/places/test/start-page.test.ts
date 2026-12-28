// Where a session started from a workstream's page works: the repo its message names, or the one the person picks.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	type PiRoamPrincipal,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, type LocationChoice, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	PHONE,
	SHOTS,
	TEST_MODEL_PROVIDER,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { Sandbox } from "../../../testing/sandboxes/contract.ts";
import { Workstream } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SANDBOXES = fileURLToPath(new URL("../../../testing/sandboxes/", import.meta.url));
const FIELD = '[contenteditable="true"]';
const STARTS_IN = "[data-places-starts-in]";
const RUNS_ON = "[data-places-runs-on]";
const LOGIN_SHELL = process.env["SHELL"];

/** A login shell that answers `repos list`, and `repos resolve --clone` after a second. */
const REPOS_COMMAND = `#!/bin/sh
case "$*" in
	*resolve*) sleep 1; cat "FOLDER/infra.json" 2>/dev/null || { echo "can't change option: zle" >&2; echo '{ "error": "infra not found" }'; exit 1; } ;;
	*) while [ -e "FOLDER/slow" ]; do sleep 0.1; done; cat "FOLDER/repos.json" ;;
esac
`;

let folder = "";
let page: OpenedPage;
let pi: WorkspaceId;
let shop: WorkspaceId;

beforeEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	folder = await realpath(await mkdtemp(join(tmpdir(), "places-start-")));

	const rows = await Promise.all(
		["storefront", "orders-api", "mailer", "docs"].map(async (name) => {
			await mkdir(join(folder, name));

			return { path: `github.com/acme/${name}`, fullPath: join(folder, name) };
		}),
	);

	await writeFile(join(folder, "repos.json"), JSON.stringify(rows));
	await mkdir(join(folder, "infra"));

	await writeFile(
		join(folder, "infra.json"),
		JSON.stringify({ path: "github.com/acme/infra", fullPath: join(folder, "infra") }),
	);

	await writeFile(join(folder, "shell"), REPOS_COMMAND.replaceAll("FOLDER", folder), { mode: 0o755 });
	process.env["SHELL"] = join(folder, "shell");

	page = await openPage({ plugins: [ROOT, SANDBOXES, TEST_MODEL_PROVIDER], as: owner, viewport: DESKTOP }, context);

	[pi, shop] = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const repos = ["storefront", "orders-api", "mailer", "infra"].map((name) => `github.com/acme/${name}`);
		const by = { kind: "person", person: page.as.person } as const;

		return [
			root,
			(await makeWorkspace(things, Workstream, { workspace: root, name: "Shop", input: { repos }, by }, ctx))
				.workspace,
		];
	}, context);

	await testModelProvider(page.server, { workspace: pi, by: page.as, script: ["On it."] }, context);
	await page.open(targetPath([pi, shop], { kind: "workspace", workspace: shop }));
});

afterEach(async () => {
	if (BROWSER_SKIP !== false) {
		return;
	}

	await page.close(context);
	process.env["SHELL"] = LOGIN_SHELL;
	await rm(folder, { recursive: true, force: true });
});

it("starts in the first repo when the message names none", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await say("Make it faster");
	assert.equal((await sessionLocation()).folder, join(folder, "storefront"));
	noErrors();
});

it("starts in the repo the message names", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await startsIn("orders-api");
	await page.browser.wait(shows("Named in your message"));
	await page.browser.screenshot(join(SHOTS, "places-start-named.png"));
	await send();
	assert.equal((await sessionLocation()).folder, join(folder, "orders-api"));
	noErrors();
});

it(
	"starts in the repo the person picks, whatever the message names, until undone",
	{ skip: BROWSER_SKIP },
	async () => {
		await startsIn("storefront");
		await page.browser.type(FIELD, "Move mailer off orders-api");
		await startsIn("mailer");
		await page.browser.wait(shows("First of the 2 repos you name"));
		await pick("orders-api");
		await page.browser.wait(shows("You chose it"));

		await page.browser.evaluate(
			`[...document.querySelectorAll("button")].find((b) => b.textContent === "Undo").click()`,
		);

		await startsIn("mailer");
		await pick("storefront");
		await send();
		assert.equal((await sessionLocation()).folder, join(folder, "storefront"));
		noErrors();
	},
);

it("clones a repo that isn't on this machine when the session starts", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await page.browser.type(FIELD, "Look at infra");
	await startsIn("storefront");
	await page.browser.click(STARTS_IN);
	await page.browser.wait(shows("On GitHub, cloned when the session starts"));
	await page.browser.screenshot(join(SHOTS, "places-start-menu.png"));
	await page.browser.evaluate(`${item("infra")}.click()`);
	await startsIn("infra");
	await page.browser.click('button[aria-label="Send"]');
	await page.browser.wait(shows("Cloning infra…"));
	await page.browser.screenshot(join(SHOTS, "places-cloning.png"));
	await page.browser.wait(shows("On it."));
	assert.equal((await sessionLocation()).folder, join(folder, "infra"));
	noErrors();
});

it("says that it is checking while the repos of this machine are read", { skip: BROWSER_SKIP }, async () => {
	await writeFile(join(folder, "slow"), "");
	await page.browser.evaluate("location.reload()");
	await page.browser.wait(`document.querySelector("${STARTS_IN}") !== null`);
	await page.browser.click(STARTS_IN);
	await page.browser.wait(`${item("storefront")}?.innerText.includes("checking…")`);
	assert.equal(await page.browser.evaluate(shows("not on this machine")), false);
	assert.equal(await page.browser.evaluate(shows("On GitHub")), false);
	await rm(join(folder, "slow"));
	await page.browser.wait(shows("On GitHub, cloned when the session starts"));
	await page.browser.wait(`!${shows("checking…")}`);
	noErrors();
});

it("keeps the message and says why when the repo can't be cloned", { skip: BROWSER_SKIP }, async () => {
	await rm(join(folder, "infra.json"));
	await startsIn("storefront");
	await page.browser.type(FIELD, "Why does the backup skip Sundays?");
	await pick("infra");
	await page.browser.click('button[aria-label="Send"]');
	await page.browser.wait(shows("infra not found"));
	await page.browser.wait(`document.querySelector('${FIELD}').innerText.includes("skip Sundays?")`);
	await startsIn("infra");
	await page.browser.screenshot(join(SHOTS, "places-clone-failed.png"));
});

it("finds a repo the workstream doesn't have yet, and starts in it", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	await page.browser.click(STARTS_IN);
	await page.browser.wait(`${item("Find another repo")} !== undefined`);
	await page.browser.evaluate(`${item("Find another repo")}.click()`);
	await page.browser.wait(`${addButton("docs")} !== undefined`);
	await page.browser.evaluate(`${addButton("docs")}.click()`);
	await startsIn("docs");
	await say("Hi");
	assert.equal((await sessionLocation()).folder, join(folder, "docs"));
	noErrors();
});

it("doesn't ask what to run on without a sandbox", { skip: BROWSER_SKIP }, async () => {
	await startsIn("storefront");
	assert.equal(await page.browser.evaluate(`document.querySelector("${RUNS_ON}") === null`), true);
});

it("starts in the sandbox the person picks, in the repo the message names", { skip: BROWSER_SKIP }, async () => {
	await addSandbox("Sandbox");
	const go = await addSandbox("Sandbox with Go");
	await runsOn("This device");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await startsIn("orders-api");
	await page.browser.click(RUNS_ON);
	await page.browser.wait(`${item("This device")}?.innerText.includes("In your own folder, the usual one here")`);
	await page.browser.wait(`${item("Sandbox with Go")}?.innerText.includes("On a copy")`);
	await page.browser.screenshot(join(SHOTS, "places-runs-on.png"));
	await page.browser.evaluate(`${item("Sandbox with Go")}.click()`);
	await runsOn("Sandbox with Go");
	await startsIn("orders-api");
	await send();
	assert.deepEqual(await sessionLocation(), { machine: go, folder: join(folder, "orders-api") });
	noErrors();
});

it("keeps the sandbox of the session defaults when a repo is named", { skip: BROWSER_SKIP }, async () => {
	const sandbox = await addSandbox("Sandbox");
	await defaultsAt({ kind: "scratch", machine: sandbox });
	await runsOn("Sandbox");
	await say("Fix the retry bug in orders-api");
	assert.deepEqual(await sessionLocation(), { machine: sandbox, folder: join(folder, "orders-api") });
	noErrors();
});

it("starts a new workstream in the sandbox of the defaults above it", { skip: BROWSER_SKIP }, async () => {
	const sandbox = await addSandbox("Sandbox");
	await defaultsAt({ kind: "scratch", machine: sandbox }, pi);
	const tools = await makeWorkstream("Tools");
	await page.open(targetPath([pi, tools], { kind: "workspace", workspace: tools }));
	await startsIn("storefront");
	await runsOn("Sandbox");
	await say("Hi");
	assert.deepEqual(await sessionLocation(), { machine: sandbox, folder: join(folder, "storefront") });
	noErrors();
});

it("offers only the sandbox where This device is disabled", { skip: BROWSER_SKIP }, async () => {
	const sandbox = await addSandbox("Team sandbox");
	await defaultsAt({ kind: "scratch", machine: sandbox });
	await disableThisDevice();
	await page.browser.wait(shows("the only machine here"));
	await runsOn("Team sandbox");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await startsIn("orders-api");
	await page.browser.screenshot(join(SHOTS, "places-only-sandbox.png"));
	await send();
	assert.deepEqual(await sessionLocation(), { machine: sandbox, folder: join(folder, "orders-api") });
	noErrors();
});

it("fits a phone", { skip: BROWSER_SKIP }, async () => {
	await addSandbox("Sandbox with Go and Postgres");
	await page.browser.size(PHONE);
	await startsIn("storefront");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await startsIn("orders-api");
	assert.equal(await page.browser.evaluate(`document.documentElement.scrollWidth <= innerWidth`), true);
	await page.browser.screenshot(join(SHOTS, "places-start-phone.png"));
	noErrors();
});

async function startsIn(repo: string): Promise<void> {
	await page.browser.wait(`document.querySelector("${STARTS_IN} strong")?.textContent === ${JSON.stringify(repo)}`);
}

async function runsOn(machine: string): Promise<void> {
	await page.browser.wait(`document.querySelector("${RUNS_ON} strong")?.textContent === ${JSON.stringify(machine)}`);
}

async function addSandbox(name: string): Promise<MachineId> {
	return page.server.host.root(async (ctx) => {
		const own = { workspace: pi, name, input: {}, by: { kind: "person", person: page.as.person } } as const;
		const { thing } = await makeThing(await ctx.get(Things, {}), Sandbox, own, ctx);

		return thing as string as MachineId;
	}, context);
}

async function makeWorkstream(name: string): Promise<WorkspaceId> {
	return page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: page.as.person } as const;
		const input = { repos: ["github.com/acme/storefront"] };

		return (await makeWorkspace(await ctx.get(Things, {}), Workstream, { workspace: pi, name, input, by }, ctx))
			.workspace;
	}, context);
}

async function defaultsAt(location: LocationChoice, workspace = shop): Promise<void> {
	await asOwner(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace, kind: SessionDefaultsKind.name, from: "" });
		const { rows } = await until(list, (all) => all.rows.some(({ from }) => from === null), ctx);
		const thing = idOf(SessionDefaultsKind, rows.find(({ from }) => from === null) ?? assert.fail());
		assert.ok(thing);
		const defaults = withTicks(await ctx.get(SessionDefaultsKind.contract, { workspace, thing }), "edit");
		await (defaults ?? assert.fail()).setFields({ location }, ctx);
	});
}

async function disableThisDevice(): Promise<void> {
	const { thing } = await page.server.host.root(async (ctx) => ctx.get(OneThing, { kind: ThisDevice.name }), context);

	await asOwner(async (ctx) => {
		const place = withTicks(await ctx.get(Workspace, { workspace: shop }), "hide");
		await (place ?? assert.fail()).hideThing({ thing: thing.value, shown: false }, ctx);
	});
}

const asOwner = async (work: (ctx: Ctx<PiRoamPrincipal>) => Promise<void>): Promise<void> =>
	(await page.server.client(page.as, context)).root(work, context);

async function pick(repo: string): Promise<void> {
	await page.browser.click(STARTS_IN);

	await page.browser.wait(
		`${item(repo)}?.getAttribute("aria-disabled") === "false" || ${item(repo)}?.ariaDisabled === null`,
	);

	await page.browser.evaluate(`${item(repo)}.click()`);
	await startsIn(repo);
}

async function say(text: string): Promise<void> {
	await page.browser.type(FIELD, text);
	await send();
}

async function send(): Promise<void> {
	await page.browser.click('button[aria-label="Send"]');
	await page.browser.wait(shows("On it."));
}

/** Where the session on the page works. */
async function sessionLocation(): Promise<{ readonly machine: string; readonly folder: string }> {
	const session = (await page.browser.evaluate<string>("location.pathname")).split("/").at(-1) as WorkspaceId;

	return page.server.host.root(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const { rows } = await until(things.list, (list) => list.rows.length > 0, ctx);
		const thing = rows.map((row) => idOf(AgentKind, row)).find((id) => id !== undefined);
		assert.ok(thing);
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });

		return (await until(agent.location, (at) => at !== null, ctx)) ?? assert.fail();
	}, context);
}

const item = (repo: string): string =>
	`[...document.querySelectorAll("[role=menuitem]")].find((i) => i.innerText.startsWith(${JSON.stringify(repo)}))`;

const addButton = (repo: string): string =>
	`[...document.querySelectorAll("li")].find((i) => i.innerText.startsWith(${JSON.stringify(repo)}))?.querySelector("button")`;

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

function noErrors(): void {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}
