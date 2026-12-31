import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	type ThingId,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { liveModel } from "../plugins/coordinator/test/live-model.ts";
import { addDesk, answersWith, as, chat, manage, start } from "../plugins/coordinator/test/world.ts";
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
	const desk = await addDesk(page.server, page.as, session);

	const begin = (name: string, repo: string, branch: string): string =>
		`await ${start({ name, task: name, repo, branch })};`;

	await answersWith(world, session, [
		script(begin("Refund endpoint", "orders-api", "feat/refund-endpoint")),
		"The order page and the mails both need refunds from orders-api, so I started a thread for the endpoint first.",
		script(
			PAUSE,
			begin("Send refund mails once", "mailer", "fix/one-refund-mail"),
			PAUSE,
			begin("Refunds in the order page", "storefront", "feat/refunds-page"),
		),
		"The endpoint is ready, so I started the order page in storefront and the double mail in mailer.",
		"The order page asks you one thing: should customers see the reason for a refund?",
	]);

	for (const name of ["Store what was refunded", "Refund reasons in Portuguese"]) {
		const finished = await chat(world, name);
		await manage({ ...world, session, desk }, page.as, async (held, ctx) => held.follow({ session: finished }, ctx));

		await as(world, page.as, async (ctx) =>
			withTicks(await ctx.get(Workspace, { workspace: place }), "move")?.archiveWorkspace(
				{ workspace: finished, archived: true },
				ctx,
			),
		);
	}

	await openAt(at, place, session);
	await at.reads("Archived");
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

const ASKS =
	"The order page shows refunds from today on. Search still lists refunded orders as paid. Could search-index read " +
	"refundedCents from orders-api? It is in the answer for one order, on branch feat/refund-endpoint.";

const ANSWERS =
	"Refunded orders now show as refunded in search. It is on branch `feat/refunded-orders` in search-index, and all tests " +
	"pass. Release orders-api first.";

it("two coordinators that write to each other", async (t) => {
	const model = await liveModel();

	t.after(() => {
		model.close();
	});

	const backend = join(import.meta.dirname, "../testing/gateway-backend");
	const at = await stage(t, "coordinator", { more: [pluginFolder("places"), backend], viewport: VIEW });
	const { page, pi, browser } = at;

	const coordinatorOf = async (name: string, queue: string) => {
		const place = await page.server.host.root(async (ctx) => {
			const by = { kind: "person", person: page.as.person } as const;
			const made = { workspace: pi, name, input: {}, by };

			return (await makeWorkspace(await ctx.get(Things, {}), Workstream, made, ctx)).workspace;
		}, context);

		const world = { server: page.server, owner: page.as, place };
		const session = await chat(world, "Coordinator");
		await addDesk(page.server, page.as, session);
		await answersWith(world, session, model.at(queue));

		return { place, session };
	};

	const search = await coordinatorOf("Faster search", "search");
	const checkout = await coordinatorOf("New checkout", "checkout");

	model.next(
		"checkout",
		script(`return await tools.write_coordinator(${JSON.stringify({ to: "Faster search", message: ASKS })});`),
		"No. Search belongs to Faster search, so I would ask its coordinator. Send my message if it is right.",
		"Search is ready too. Release in this order: orders-api, then search-index and storefront.",
	);

	model.next(
		"search",
		"The field is there, and search needs one change to use it. New checkout gets the answer then.",
	);

	await openAt(at, checkout.place, checkout.session);
	await at.say("Does search know about refunds too?", "Send my message if it is right.");
	await browser.wait('document.querySelector("[data-letter]") !== null');
	await at.shot("message");
	await browser.click("[data-letter-send]");
	await at.reads("Sent to Faster search", "[data-posted]");
	await openAt(at, search.place, search.session);
	await at.reads("New checkout gets the answer then.");

	model.next(
		"search",
		(held) => {
			const message = /\(message ([\w-]+)\)/.exec(held)?.[1];

			return script(`return await tools.answer_coordinator(${JSON.stringify({ message, answer: ANSWERS })});`);
		},
		"I told New checkout.",
	);

	await at.say("Is it done?", "I told New checkout.");
	await openAt(at, checkout.place, checkout.session);
	await at.reads("Search is ready too.");
	await at.shot("answered");
});
