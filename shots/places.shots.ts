import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	participant,
	SIGN_IN_STORAGE,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type PagePerson, person, targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { IndexKind } from "../plugins/places/contract.ts";
import { FIRST_MAKING, Sandbox } from "../plugins/sandboxes/contract.ts";
import { folderNamed, modelIn, PHONE, pluginFolder, type Stage, stage, WINDOW } from "./stage.ts";

const repo = (name: string): string => `github.com/northwind/${name}`;

const MEMORY = `Checkout moves from the old shop to \`storefront\`, one step at a time.

## Decided

- Login sessions live in Postgres, not Redis.
- Prices are in cents everywhere, also in the order mails.

## Next

- The payment form, once \`orders-api\` answers refunds.
- Ask Ben before anything changes in \`infra\`.
`;

const PROFILE = {
	file: { id: "work", kind: "profile", name: "Work", model: { model: "faux-1", thinking: "medium" } },
	instructions: "Small pull requests, one change each. Ask before touching production.",
	skills: { release: "Cut a release: changelog, tag, deploy.", incident: "Write up an incident." },
};

const WORKSTREAMS = {
	checkout: {
		file: {
			id: "checkout",
			kind: "workstream",
			name: "New checkout",
			repos: [repo("storefront"), repo("orders-api"), repo("mailer"), repo("infra")],
			references: [
				{ repo: repo("design-system"), reason: "The buttons and forms the storefront uses" },
				{
					url: "https://tickets.northwind.example/SHOP",
					name: "SHOP tickets",
					reason: "What is planned and who has it",
				},
				{
					url: "https://dash.northwind.example/checkout",
					name: "Checkout dashboard",
					reason: "Failed payments, before and after a release",
					repo: repo("orders-api"),
				},
			],
			connections: [
				{ from: repo("storefront"), to: repo("orders-api"), kind: "consumes", note: "Carts, orders and refunds." },
				{ from: repo("storefront"), to: repo("design-system"), kind: "depends-on", note: "" },
				{ from: repo("orders-api"), to: repo("mailer"), kind: "consumes", note: "Order and refund mails." },
				{
					from: repo("orders-api"),
					to: repo("infra"),
					kind: "deploys-to",
					note: "The orders service on staging and production.",
				},
				{ from: repo("mailer"), to: repo("infra"), kind: "deploys-to", note: "" },
				{
					from: repo("storefront"),
					to: repo("search-index"),
					kind: "consumes",
					note: "The search box and its suggestions.",
				},
			],
		},
		instructions: "The old shop stays up until the last customer has moved.",
		skills: { staging: "Compare old and new checkout on staging." },
	},
	search: {
		file: {
			id: "search",
			kind: "workstream",
			name: "Faster search",
			repos: [repo("search-index"), repo("catalog")],
			connections: [
				{ from: repo("search-index"), to: repo("catalog"), kind: "consumes", note: "Every product, each night." },
			],
		},
		instructions: "Measure before and after.",
		skills: {},
	},
	partners: {
		file: {
			id: "partners",
			kind: "workstream",
			name: "Docs for partners",
			repos: [repo("partner-docs")],
			connections: [
				{
					from: repo("partner-docs"),
					to: repo("orders-api"),
					kind: "depends-on",
					note: "The API pages are made from its spec.",
				},
			],
			workstreams: [{ id: "search", reason: "Partners ask how their products rank" }],
		},
		instructions: "Plain English.",
		skills: {},
	},
};

interface Written {
	readonly file: object;
	readonly instructions: string;
	readonly skills: Readonly<Record<string, string>>;
}

async function write(folder: string, { file, instructions, skills }: Written): Promise<void> {
	await mkdir(folder, { recursive: true });
	await writeFile(join(folder, "place.json"), JSON.stringify(file));
	await writeFile(join(folder, "instructions.md"), instructions);

	for (const [name, description] of Object.entries(skills)) {
		await mkdir(join(folder, "skills", name), { recursive: true });

		await writeFile(
			join(folder, "skills", name, "SKILL.md"),
			`---\nname: ${name}\ndescription: ${description}\n---\n`,
		);
	}
}

/** Answers the plugin's `repos list` with the shop's repos. */
async function withRepos(t: TestContext, more: readonly string[]): Promise<void> {
	const folder = await folderNamed(t, "machine");

	const rows = ["storefront", "orders-api", ...more].map((name) => ({
		path: repo(name),
		fullPath: join(folder, name),
	}));

	await Promise.all(rows.map(async ({ fullPath }) => mkdir(fullPath, { recursive: true })));
	await writeFile(join(folder, "shell"), `#!/bin/sh\necho '${JSON.stringify(rows)}'\n`, { mode: 0o755 });
	const before = process.env["SHELL"];
	process.env["SHELL"] = join(folder, "shell");

	t.after(() => {
		process.env["SHELL"] = before;
	});
}

async function imported(t: TestContext, at: Stage, more: readonly string[] = []) {
	const folder = await folderNamed(t, "places");
	await withRepos(t, more);
	const by = { kind: "person", person: at.page.as.person } as const;
	await modelIn(at.page, at.pi, ["ok"]);
	await write(folder, PROFILE);
	await Promise.all(Object.entries(WORKSTREAMS).map(async ([name, place]) => write(join(folder, name), place)));
	await writeFile(join(folder, "checkout", "memory.md"), MEMORY);

	const { work, checkout } = await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: at.pi, kind: IndexKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the index", ctx))).rows;
		const thing = row === undefined ? undefined : idOf(IndexKind, row);

		if (thing === undefined) {
			throw new Error("no index came with the plugin");
		}

		const index = withTicks(await ctx.get(IndexKind.contract, { workspace: at.pi, thing }), "files");
		const made = await index?.importFolder({ folder, parent: at.pi }, ctx);
		const [found] = (await index?.search({ query: "Checkout moves" }, ctx)) ?? [];

		if (made === undefined || found === undefined) {
			throw new Error("the places weren't imported");
		}

		return { work: made.workspace as WorkspaceId, checkout: found.workstream as WorkspaceId };
	}, context);

	await at.page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});

		for (const name of ["Move the payment form", "Refund mails"]) {
			await makeWorkspace(things, SessionWorkspace, { workspace: checkout, name, input: {}, by }, ctx);
		}
	}, context);

	const open = async (...path: readonly WorkspaceId[]): Promise<void> => {
		const workspace = path.at(-1) ?? at.pi;
		await at.page.open(targetPath([at.pi, ...path], { kind: "workspace", workspace }));
		await at.reads("What sessions get");
	};

	return { work, checkout, open };
}

it("a workstream, its map, what its sessions get, and its profile", async (t) => {
	const at = await stage(t, "places", { viewport: { ...WINDOW, height: 960 } });
	const { shot, choose, reads, browser, size } = at;
	const { work, checkout, open } = await imported(t, at);
	await open(work, checkout);
	await reads("Login sessions live in Postgres");
	await browser.wait(`document.querySelector("[data-places-starts-in] strong")?.textContent === "storefront"`);
	await shot("workstream");
	await choose("Map");
	await browser.click('button[title$="orders-api"]');
	await shot("map");

	await browser.evaluate(
		`[...document.querySelectorAll("button")].find((e) => e.innerText.startsWith("Instructions")).click()`,
	);

	await browser.wait(`document.querySelector("[role=dialog]")`);
	await shot("instructions");
	await open(work);
	await reads("New checkout");
	await size({ ...WINDOW, height: 860 });
	await choose("Map");
	await shot("workstreams");
	await choose("List");
	await size({ ...WINDOW, height: 700 });
	await browser.click('button[aria-haspopup="menu"][data-place-menu], header button[aria-haspopup="menu"]');
	await choose("Apply place.json again");
	await browser.wait(`!document.body.innerText.includes("couldn't be used")`);
	await shot("profile");
});

it("a message that names the repo to start in", async (t) => {
	const at = await stage(t, "places", { viewport: { ...WINDOW, height: 560 } });
	const { work, checkout, open } = await imported(t, at);
	await open(work, checkout);
	await at.browser.type('[contenteditable="true"]', "Refunds fail when orders-api retries");
	await at.reads("Named in your message");
	await at.browser.click("[data-places-starts-in]");
	await at.browser.wait(`document.querySelector("[role=menu]")`);
	await at.shot("start");
});

it("the machines a session can run on", async (t) => {
	const viewport = { ...WINDOW, height: 560 };
	const at = await stage(t, "places", { more: [pluginFolder("sandboxes")], viewport });
	const { work, checkout, open } = await imported(t, at);

	await at.page.server.host.root(async (ctx) => {
		const by = { kind: "person", person: at.page.as.person } as const;
		const input = { ...FIRST_MAKING, image: "golang:1" };

		await makeThing(
			await ctx.get(Things, {}),
			Sandbox,
			{ workspace: at.pi, name: "Sandbox with Go", input, by },
			ctx,
		);
	}, context);

	await open(work, checkout);
	await at.browser.type('[contenteditable="true"]', "Refunds fail when orders-api retries");
	await at.reads("Named in your message");
	await at.browser.click("[data-places-runs-on]");
	await at.reads("Sandbox with Go");
	await at.shot("runs-on");
});

it("a repo to add, some of them from another plugin", async (t) => {
	const sources = fileURLToPath(new URL("../testing/repo-sources/", import.meta.url));
	const at = await stage(t, "places", { more: [sources], viewport: { ...WINDOW, height: 660 } });
	const { work, checkout, open } = await imported(t, at, ["payments-docs"]);
	await open(work, checkout);
	await at.choose("Add");
	await at.type("[role=dialog] input", "payment");
	await at.reads("The payment form");
	await at.shot("add-repo");
});

/** Signs the page in as `who` from the next page it opens. */
async function signIn({ page: { server }, browser }: Stage, { person: id, name }: PagePerson): Promise<void> {
	const { token } = await server.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person: id, name, provider: "test", subject: id, label: "pictures", kind: "browser" },
				ctx,
			),
		context,
	);

	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
}

it("who can start sessions, and a participant's message box", async (t) => {
	const at = await stage(t, "places", { more: [pluginFolder("sandboxes")], viewport: { ...WINDOW, height: 560 } });
	const { work, checkout, open } = await imported(t, at);
	const { server, as } = at.page;

	const sandbox = await server.host.root(async (ctx) => {
		const by = { kind: "person", person: as.person } as const;
		const own = { workspace: at.pi, name: "Team sandbox", input: { ...FIRST_MAKING, image: "node:26" }, by };

		return (await makeThing(await ctx.get(Things, {}), Sandbox, own, ctx)).thing as string as MachineId;
	}, context);

	await (await server.client(as, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: checkout, kind: SessionDefaultsKind.name, from: "" });
		const { rows } = await until(list, (all) => all.rows.some(({ from }) => from === null), within("defaults", ctx));
		const row = rows.find(({ from }) => from === null);
		const thing = row === undefined ? undefined : idOf(SessionDefaultsKind, row);

		if (thing === undefined) {
			throw new Error("the workstream has no session defaults");
		}

		const defaults = withTicks(await ctx.get(SessionDefaultsKind.contract, { workspace: checkout, thing }), "edit");
		await defaults?.setFields({ location: { kind: "scratch", machine: sandbox } }, ctx);
	}, context);

	await open(work, checkout);
	await at.press('header button[aria-haspopup="menu"]');
	await at.choose("Who can start sessions…");
	await at.reads("They start in Team sandbox");
	await at.press("[role=dialog] [role=switch]");
	await at.browser.wait(`document.querySelector("[role=dialog] [role=switch]")?.ariaChecked === "true"`);
	await at.shot("who-starts");
	await signIn(at, await person(server, { name: "Ben", in: [checkout], role: participant }, context));
	await open(work, checkout);
	await at.reads("the only choice for participants");
	await at.browser.type('[contenteditable="true"]', "Refunds fail when orders-api retries");
	await at.shot("participant");
});

it("a workstream on a phone", async (t) => {
	const at = await stage(t, "places");
	const { work, checkout, open } = await imported(t, at);
	await open(work, checkout);
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.shot("phone");
});
