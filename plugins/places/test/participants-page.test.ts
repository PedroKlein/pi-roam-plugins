// A Participant's message box on a workstream's page, and the switch that gives it to them.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	participant,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { AgentKind, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	type PagePerson,
	PHONE,
	person,
	SHOTS,
	TEST_MODEL_PROVIDER,
	type TestServer,
	targetPath,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";
import { Sandbox } from "../../../testing/sandboxes/contract.ts";
import { IndexKind, Workstream } from "../contract.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const SANDBOXES = fileURLToPath(new URL("../../../testing/sandboxes/", import.meta.url));
const FIELD = '[contenteditable="true"]';
const SWITCH = "[role=dialog] [role=switch]";

interface Shop {
	readonly pi: WorkspaceId;
	readonly shop: WorkspaceId;
	readonly sandbox: MachineId;
}

let page: OpenedPage;
let at: Shop;

afterEach(async () => {
	if (BROWSER_SKIP === false) {
		await page.close(context);
	}
});

it("lets a Participant start a session in the sandbox and talk in it", { skip: BROWSER_SKIP }, async () => {
	await openAs("participant", { sandbox: true, on: true, model: false });
	await page.browser.wait(shows("the only choice for participants"));
	assert.equal(await runsOn(), "Team sandbox");
	await page.browser.type(FIELD, "Fix the retry bug in orders-api");
	await page.browser.screenshot(join(SHOTS, "places-participant.png"));
	await page.browser.click('button[aria-label="Send"]');
	await page.browser.wait(shows("On it."));
	await page.browser.screenshot(join(SHOTS, "places-participant-session.png"));
	assert.equal(await machineOfSession(), at.sandbox);
	noErrors();
});

it("fits a phone", { skip: BROWSER_SKIP }, async () => {
	await openAs("participant", { sandbox: true, on: true });
	await page.browser.size(PHONE);
	await page.browser.wait(shows("Runs on"));
	assert.equal(await page.browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
	await page.browser.screenshot(join(SHOTS, "places-participant-phone.png"));
	noErrors();
});

it("tells a Participant why there is no box without a sandbox", { skip: BROWSER_SKIP }, async () => {
	await openAs("participant", { sandbox: false, on: true });
	await page.browser.wait(shows("this workstream's sessions don't start in a sandbox"));
	assert.equal(await page.browser.evaluate(`document.querySelector('${FIELD}') === null`), true);
	await page.browser.screenshot(join(SHOTS, "places-participant-no-sandbox.png"));
	noErrors();
});

it("lets an Admin turn it on and off again", { skip: BROWSER_SKIP }, async () => {
	await openAs("owner", { sandbox: true, on: false });
	await page.browser.wait(shows("What sessions get"));
	await page.browser.click('header button[aria-haspopup="menu"]');
	await page.browser.wait(`${item("Who can start sessions")} !== undefined`);
	await page.browser.evaluate(`${item("Who can start sessions")}.click()`);
	await page.browser.wait(shows("They start in Team sandbox, never on this device."));
	await page.browser.screenshot(join(SHOTS, "places-who-starts.png"));
	await turn(true);
	assert.equal((await rules()).participants, true);
	await turn(false);
	assert.equal((await rules()).participants, false);
	noErrors();
});

async function turn(on: boolean): Promise<void> {
	await page.browser.click(SWITCH);

	await page.browser.wait(
		`document.querySelector("${SWITCH}")?.getAttribute("aria-checked") === "${String(on)}" && document.querySelector("${SWITCH}")?.getAttribute("aria-disabled") !== "true"`,
	);
}

async function openAs(
	who: "owner" | "participant",
	{ sandbox, on, model = true }: { readonly sandbox: boolean; readonly on: boolean; readonly model?: boolean },
): Promise<void> {
	const signIn = async (server: TestServer): Promise<PagePerson> => {
		const boss = await owner(server, context);
		at = await makeShop(server, boss, { sandbox, model });

		if (on) {
			await (await server.client(boss, context)).root(async (ctx) => {
				await withTicks(await indexIn(ctx), "start")?.letParticipants({ on }, ctx);
			}, context);
		}

		return who === "owner" ? boss : person(server, { name: "Ana", in: [at.shop], role: participant }, context);
	};

	page = await openPage({ plugins: [ROOT, SANDBOXES, TEST_MODEL_PROVIDER], as: signIn, viewport: DESKTOP }, context);
	await page.open(targetPath([at.pi, at.shop], { kind: "workspace", workspace: at.shop }));
}

/** A workstream whose session defaults name the sandbox and the model, or leave them out. */
async function makeShop(
	server: TestServer,
	boss: PagePerson,
	named: { readonly sandbox: boolean; readonly model: boolean },
): Promise<Shop> {
	const by = { kind: "person", person: boss.person } as const;

	const made = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const pi = await things.pi({}, ctx);

		const { thing } = await makeThing(things, Sandbox, { workspace: pi, name: "Team sandbox", input: {}, by }, ctx);

		return { pi, sandbox: thing as string as MachineId };
	}, context);

	const { pi, sandbox } = made;
	const provider = await testModelProvider(server, { workspace: pi, by: boss, script: ["On it."] }, context);

	const shop = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { repos: ["github.com/northwind/storefront", "github.com/northwind/orders-api"] };
		const own = { workspace: pi, name: "New checkout", input, by };
		const { workspace } = await makeWorkspace(things, Workstream, own, ctx);

		const defaults = {
			model: named.model ? { provider, model: ids.model("faux-1"), thinking: "off" as const } : null,
			location: named.sandbox ? ({ kind: "scratch", machine: sandbox } as const) : null,
			shared: true,
			opensWith: null,
		} as const;

		await makeThing(
			things,
			SessionDefaultsKind,
			{ workspace, name: "Session defaults", input: { defaults }, by },
			ctx,
		);

		return workspace;
	}, context);

	return { pi, shop, sandbox };
}

type Client = Parameters<Parameters<TestServer["host"]["root"]>[0]>[0];

async function indexIn(ctx: Client) {
	const { list } = await ctx.get(ThingsList, { workspace: at.shop, kind: IndexKind.name, from: "" });
	const { rows } = await until(list, (all) => all.rows.length > 0, ctx);
	const thing = rows.map((row) => idOf(IndexKind, row)).find((id) => id !== undefined);
	assert.ok(thing);

	return ctx.get(IndexKind.contract, { workspace: at.shop, thing });
}

const rules = async () =>
	(await page.server.client(page.as, context)).root(
		async (ctx) => (withTicks(await indexIn(ctx), "read") ?? assert.fail()).startRules({}, ctx),
		context,
	);

async function machineOfSession(): Promise<string> {
	const session = (await page.browser.evaluate<string>("location.pathname")).split("/").at(-1) as WorkspaceId;

	return page.server.host.root(async (ctx) => {
		const things = await ctx.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
		const { rows } = await until(things.list, (list) => list.rows.length > 0, ctx);
		const thing = rows.map((row) => idOf(AgentKind, row)).find((id) => id !== undefined);
		assert.ok(thing);
		const agent = await ctx.get(AgentKind.contract, { workspace: session, thing });

		return ((await until(agent.location, (where) => where !== null, ctx)) ?? assert.fail()).machine;
	}, context);
}

const runsOn = async (): Promise<string> =>
	page.browser.evaluate('document.querySelector("[data-places-runs-on] strong").innerText');

const item = (label: string): string =>
	`[...document.querySelectorAll("[role=menuitem]")].find((i) => i.innerText.startsWith(${JSON.stringify(label)}))`;

const shows = (text: string): string => `document.body.innerText.includes(${JSON.stringify(text)})`;

function noErrors(): void {
	assert.deepEqual(page.browser.errors, []);
	assert.deepEqual(page.server.errors, []);
}
