// The Workbench on a real page, beside a chat that the test model answers.
import assert from "node:assert/strict";
import { afterEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, type ViewId, Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import {
	BROWSER_SKIP,
	DESKTOP,
	type OpenedPage,
	openPage,
	owner,
	Place,
	person,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
} from "@earendil-works/pi-roam/v1/testing";
import { type BenchId, BenchView, PluginsView, TestPiView } from "../contract.ts";
import { keep, ROAM, sessionWithBench, TRIED } from "./made.ts";
import { type Shop, shop } from "./shop.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

let page: OpenedPage | undefined;
let repo: Shop | undefined;

afterEach(async () => {
	await page?.close(context);
	repo?.remove();
});

interface Opened {
	readonly page: OpenedPage;
	readonly bench: BenchId;
	readonly show: (view: ViewId) => Promise<void>;
	readonly chat: () => Promise<void>;
}

async function open(role: "owner" | "viewer" = "owner"): Promise<Opened> {
	const made = shop();
	repo = made;
	const plugins = [ROOT, TEST_PLACES, TEST_MODEL_PROVIDER];

	const opened = await openPage(
		{
			plugins,
			as: async (at, ctx) => (role === "owner" ? owner(at, ctx) : person(at, { name: "Leo" }, ctx)),
			viewport: DESKTOP,
		},
		context,
	);

	page = opened;
	const { server } = opened;
	const by = await owner(server, context);

	const { pi, home } = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const root = await things.pi({}, ctx);
		const at = { workspace: root, name: "My plugins", input: {}, by: { kind: "person", person: by.person } } as const;

		return { pi: root, home: (await makeWorkspace(things, Place, at, ctx)).workspace };
	}, context);

	const { session, bench } = await sessionWithBench({ server, home, by, folder: made.deploys, answers: ["Done."] });

	if (role === "viewer") {
		await (await server.client(by, context)).root(async (ctx) => {
			const share = withTicks(await ctx.get(Workspace, { workspace: home }), "share");
			await share?.setRole({ party: { kind: "person", person: opened.as.person }, role }, ctx);
		}, context);
	}

	return {
		page: opened,
		bench,
		show: async (view) =>
			opened.open(
				targetPath(
					[pi, home, session],
					{ kind: "thing", workspace: session, thing: bench },
					{ kind: "view", view },
				),
			),
		chat: async () => opened.open(targetPath([pi, home, session], { kind: "workspace", workspace: session })),
	};
}

const reads = async ({ browser }: OpenedPage, text: string): Promise<void> =>
	browser.wait(`document.body.innerText.replace(/\\s+/g, " ").includes(${JSON.stringify(text)})`);

it("has Pi fix what a test Pi found", { skip: BROWSER_SKIP }, async () => {
	const { page: at, bench, show, chat } = await open();
	await keep(at.server, bench, "try", TRIED);
	await show(BenchView);
	await reads(at, "A Viewer sees a button they may not use");
	await at.browser.click("[data-workbench-fix]");
	await at.browser.wait(`!document.querySelector("[data-workbench-fix]:is(:disabled, [aria-busy=true])")`);
	await chat();
	await reads(at, "src/board.tsx:9");
	await reads(at, "Done.");
});

it("shows a Viewer what was found, and nothing to press", { skip: BROWSER_SKIP }, async () => {
	const { page: at, bench, show } = await open("viewer");
	await keep(at.server, bench, "try", TRIED);
	await show(BenchView);
	await reads(at, "A Viewer sees a button they may not use");
	const pressable = `[...document.querySelectorAll("[data-workbench] button:not([data-workbench-section])")].map((e) => e.innerText)`;
	assert.deepEqual(await at.browser.evaluate<string[]>(pressable), []);
});

it("says which plugins a new Pi Roam breaks", { skip: BROWSER_SKIP }, async () => {
	const { page: at, bench, show } = await open();
	await keep(at.server, bench, "roam", ROAM);
	await show(PluginsView);
	await reads(at, "Not yet. 2 of 11 plugins need work first.");
	await reads(at, "Ask Pi to fix all 2");
	await reads(at, "8 work as they are");
	await at.browser.click("[data-workbench-fix]");
	await reads(at, "- Deploys: ");
	await reads(at, "- Invoices: ");
});

it("tells which file draws a part of the test Pi's page", { skip: BROWSER_SKIP }, async () => {
	const { page: at, show } = await open();
	await show(TestPiView);
	await reads(at, "Try it");
	await at.browser.click("[data-workbench-run=try]");
	await at.browser.wait(`document.querySelector("[data-workbench-screen]")`);
	await at.browser.click('[data-workbench-place="Below"]');
	await at.browser.wait(`document.querySelector("[data-workbench-marked]")`);

	await at.browser.evaluate(`(() => {
		const line = document.querySelector("[data-workbench-marked]").getBoundingClientRect();
		const at = { bubbles: true, clientX: line.x + line.width / 2, clientY: line.y + line.height / 2 };
		document.querySelector("[data-workbench-screen]").dispatchEvent(new MouseEvent("click", at));
	})()`);

	await reads(at, "Checkout waits for Ana");
	await reads(at, "src/waiting-line.tsx:21");
	await reads(at, "composerPart");
	await at.browser.click("[data-workbench-change]");
	await reads(at, "Ask me what should change.");
});
