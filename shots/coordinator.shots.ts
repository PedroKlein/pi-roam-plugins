import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	type ThingId,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { addDesk, answersWith, callsOf, chat } from "../plugins/coordinator/test/world.ts";
import { Workstream } from "../plugins/places/contract.ts";
import { folderNamed, homeWith, modelIn, PHONE, pluginFolder, type Stage, script, stage, WINDOW } from "./stage.ts";

const VIEW = { ...WINDOW, width: 1360, height: 920 };
const PAUSE = 'await tools.bash({ command: "sleep 4" });';
const SAID = "Customers should see their refund in the order page, and get one mail about it, not two.";

const QUESTION = {
	label: "Reason",
	prompt: "Show the reason for a refund to the customer?",
	type: "single",
	options: [{ label: "Only the amount and date" }, { label: "Also the reason" }],
};

/** What the model of each thread says, in the order the coordinator starts them. */
const THREADS = {
	"Refund endpoint": [
		"The endpoint answers with the amount in cents and the date. All tests pass, on branch `feat/refund-endpoint`.",
	],
	"Send refund mails once": [callAnswer("bash", { command: "sleep 200" })],
	"Refunds in the order page": [
		script(`return await tools.pedroklein__ask__tools__ask(${JSON.stringify({ questions: [QUESTION] })});`),
		"The page lists refunds. I asked whether to show the reason for one.",
	],
};

/** Answers `repos wt` with a folder named after the repo. */
async function withRepos(t: TestContext): Promise<void> {
	const folder = await folderNamed(t, "northwind");
	await Promise.all(["storefront", "orders-api", "mailer"].map(async (name) => mkdir(join(folder, name))));
	const path = `${folder}/$(echo "$2" | cut -d"'" -f2)`;
	await writeFile(join(folder, "shell"), `#!/bin/sh\necho "{\\"path\\": \\"${path}\\"}"\n`, { mode: 0o755 });
	const before = process.env["SHELL"];
	process.env["SHELL"] = join(folder, "shell");

	t.after(() => {
		process.env["SHELL"] = before;
	});
}

/** A Workstream whose coordinator has three threads: one done, one working, one that asks. */
async function atWork(t: TestContext) {
	await withRepos(t);
	const at = await stage(t, "coordinator", { more: [pluginFolder("places"), pluginFolder("ask")], viewport: VIEW });
	const { page, pi, browser } = at;
	const [first, ...later] = await Promise.all(Object.values(THREADS).map(async (says) => modelIn(page, pi, says)));

	const { place, thing } = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const by = { kind: "person", person: page.as.person } as const;
		const made = { workspace: pi, name: "New checkout", input: {}, by };
		const { workspace } = await makeWorkspace(things, Workstream, made, ctx);
		const defaults = { model: first ?? null, location: null, shared: true, opensWith: null };
		const own = { workspace, name: "Session defaults", input: { defaults }, by };

		return { place: workspace, thing: (await makeThing(things, SessionDefaultsKind, own, ctx)).thing };
	}, context);

	const world = { server: page.server, owner: page.as, place };
	await chat(world, "Try the new date picker");
	const session = await chat(world, "Coordinator");
	const call = callsOf(await addDesk(page.server, page.as, session));

	const start = (name: string, repo: string, branch: string): string =>
		`await ${call("start", { name, task: name, repo, branch })};`;

	await answersWith(world, session, [
		script(start("Refund endpoint", "orders-api", "feat/refund-endpoint")),
		"The order page and the mails both need refunds from orders-api, so I started a thread for the endpoint first.",
		script(
			PAUSE,
			start("Send refund mails once", "mailer", "fix/one-refund-mail"),
			PAUSE,
			start("Refunds in the order page", "storefront", "feat/refunds-page"),
		),
		"The endpoint is ready, so I started the order page in storefront and the double mail in mailer.",
		"The order page asks you one thing: should customers see the reason for a refund?",
	]);

	await openAt(at, place, session);
	await at.reads("No threads yet");
	const said = at.say(SAID, "The order page asks you one thing");

	for (const [index, model] of later.entries()) {
		await at.reads(Object.keys(THREADS)[index] ?? "", "[data-threads]");
		await setDefault(at, place, thing, model);
	}

	await said;
	await browser.wait(`document.querySelector("[data-asked]")?.innerText.includes("Also the reason")`);

	return { ...at, place };
}

/** What the next session in `place` runs on. */
const setDefault = async (at: Stage, workspace: WorkspaceId, thing: ThingId, model: ModelChoice): Promise<void> =>
	(await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const defaults = await ctx.get(SessionDefaultsKind.contract, { workspace, thing });
		await withTicks(defaults, "edit")?.setFields({ model }, ctx);
	}, context);

const openAt = async ({ page, pi }: Stage, place: WorkspaceId, session?: SessionId): Promise<void> => {
	const last = session ?? place;
	const path = session === undefined ? [pi, place] : [pi, place, last];
	await page.open(targetPath(path, { kind: "workspace", workspace: last }));
};

it("a coordinator with its threads, and the Workstream they are in", async (t) => {
	const at = await atWork(t);
	await at.shot("coordinator");
	await openAt(at, at.place);
	await at.reads("Asks: Show the reason", "[data-place-threads]");
	await at.shot("workstream");
	await at.size(PHONE);
	await at.shot("phone");
});

it("a new coordinator", async (t) => {
	const at = await stage(t, "coordinator", { viewport: { ...WINDOW, height: 560 } });
	const { home } = await homeWith(at, "Thesis", ["ok"], await folderNamed(t, "thesis"));
	await openAt(at, home);
	await at.press('[aria-label="Actions for Thesis"]');
	await at.choose("New…");
	await at.type("[role=dialog] input", "Coordinator");
	await at.choose("Coordinator\nCoordinator");
	await at.reads("New coordinator", "[role=dialog]");
	await at.shot("new");
});
