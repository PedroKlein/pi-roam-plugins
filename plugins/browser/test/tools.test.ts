import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, it } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, idOf, type SessionId, ThingsList } from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	ids,
	owner,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";

import { BrowserApp, BrowserView, ToolsKind } from "../contract.ts";
import { hangingSite, site } from "./browsing.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

const PAGE =
	"data:text/html,<title>Form</title><h1>Sign up</h1>" +
	"<input placeholder=Name oninput=\"document.querySelector('p').textContent='Hi '+this.value\"><p></p>";

const ASKS =
	"data:text/html,<button onclick=\"document.querySelector('p').textContent='Hi '+prompt('Your name?')\">Ask</button><p></p>";

const MAIN = "1" as ConversationKey;

const NO_AGENT_BROWSER = installed() ? false : "agent-browser isn't installed";

const EDGE = "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge";

const NO_EDGE = existsSync(EDGE) ? NO_AGENT_BROWSER : "Microsoft Edge isn't installed";

const APP = [EDGE, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/chromium"].find(
	existsSync,
);

const USER_AGENT = "data:text/html,<title>Agent</title><script>document.write(navigator.userAgent)</script>";

const ME = "<title>Me</title><p></p><script>document.querySelector('p').textContent = document.cookie</script>";

let t: TestServer | undefined;
let h: TestHarness | undefined;

beforeEach(async () => {
	if (NO_AGENT_BROWSER !== false) {
		return;
	}

	t = await testServer({ plugins: [ROOT, TEST_MODEL_PROVIDER], bases: "installed" }, context);

	const machine = await t.host.root(
		async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
		context,
	);

	h = await testHarness(
		t,
		{ plugins: [ROOT, builtInPlugin("environments")], location: { machine, folder: ids.folder(t.home) } },
		context,
	);
});

afterEach(async () => {
	try {
		await script('await tools.pedroklein__browser__tools__close({}); return "closed";').catch(() => undefined);
		await h?.close(context);
	} finally {
		await t?.close(context);
	}
});

it(
	"opens a page, fills a field by its ref, reads the page and takes a screenshot",
	{ skip: NO_AGENT_BROWSER },
	async () => {
		const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		const opened = await b.open({ url: ${JSON.stringify(PAGE)} });
		const { snapshot } = await b.snapshot({});
		const ref = "@" + /textbox "Name" \\[ref=(e\\d+)\\]/.exec(snapshot)[1];
		await b.fill({ target: ref, text: "Ann" });
		await b.wait({ text: "Hi Ann" });
		const { content } = await b.read({});
		const shot = await b.screenshot({});
		return { title: opened.title, snapshot, content, path: shot.path, mime: shot.image.mimeType, bytes: shot.image.data.length };
	`);

		assert.equal(answer["title"], "Form");
		assert.match(String(answer["snapshot"]), /textbox "Name"/);
		assert.match(String(answer["content"]), /Hi Ann/);
		assert.match(String(answer["path"]), /browser-\d+\.png$/);
		assert.equal(answer["mime"], "image/png");
		assert.ok(Number(answer["bytes"]) > 100);
	},
);

it("closes a browser whose page hangs, so the next call starts a new one", { skip: NO_AGENT_BROWSER }, async () => {
	await using hanging = await hangingSite();

	const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		let error = null;
		try {
			await b.open({ url: ${JSON.stringify(hanging.url)} });
		} catch (e) {
			error = String(e);
		}
		const started = Date.now();
		const opened = await b.open({ url: ${JSON.stringify(PAGE)} });
		return { error, title: opened.title, ms: Date.now() - started };
	`);

	assert.match(String(answer["error"]), /didn't answer/);
	assert.equal(answer["title"], "Form");
	assert.ok(Number(answer["ms"]) < 15_000, `the next open took ${String(answer["ms"])} ms`);
});

it("runs the browser app an owner chose, and only one installed", { skip: NO_EDGE }, async () => {
	try {
		const { apps } = await chooseApp(EDGE);
		assert.ok(apps.some((app) => app.name === "Microsoft Edge" && app.path === EDGE));

		const answer = await script(`
			const b = tools.pedroklein__browser__tools;
			await b.open({ url: ${JSON.stringify(USER_AGENT)} });
			return await b.read({});
		`);

		assert.match(String(answer["content"]), /Edg\//);
		await assert.rejects(chooseApp("/bin/sh"), /not a browser app installed/);
	} finally {
		await chooseApp(null);
	}
});

it(
	"keeps a running browser, its page and its sign-ins when an owner chooses another app",
	{ skip: APP === undefined ? "no other browser app is installed" : NO_AGENT_BROWSER },
	async () => {
		assert.ok(APP !== undefined);
		const at = await site({ "/": `<title>Shop</title><script>document.cookie = "who=ann"</script>`, "/me": ME });

		try {
			await script(`return await tools.pedroklein__browser__tools__open({ url: "${at.url}/" })`);
			await chooseApp(APP);

			const answer = await script(`
				const b = tools.pedroklein__browser__tools;
				const { tabs } = await b.tab({ action: "list" });
				await b.open({ url: "${at.url}/me" });
				return { page: tabs[0].url, ...(await b.read({})) };
			`);

			assert.equal(answer["page"], `${at.url}/`);
			assert.match(String(answer["content"]), /who=ann/);
		} finally {
			await chooseApp(null);
			await at[Symbol.asyncDispose]();
		}
	},
);

it("answers agent-browser's error when a ref doesn't exist", { skip: NO_AGENT_BROWSER }, async () => {
	const answer = await script(`
		await tools.pedroklein__browser__tools__open({ url: ${JSON.stringify(PAGE)} });
		try {
			await tools.pedroklein__browser__tools__click({ target: "@e99" });
			return { error: null };
		} catch (error) {
			return { error: String(error) };
		}
	`);

	assert.match(String(answer["error"]), /Unknown ref: e99/);
});

it("tells of a dialog in the way, and answers it", { skip: NO_AGENT_BROWSER }, async () => {
	const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		await b.open({ url: ${JSON.stringify(ASKS)} });
		const { warning } = await b.click({ target: "button" });
		const asked = await b.dialog({});
		const after = await b.dialog({ accept: true, text: "-Ann" });
		const { content } = await b.read({});
		return { warning, asked, after, content };
	`);

	assert.match(String(answer["warning"]), /Your name\?/);
	assert.deepEqual(answer["asked"], { open: true, message: "Your name?" });
	assert.deepEqual(answer["after"], { open: false });
	assert.match(String(answer["content"]), /Hi -Ann/);
});

it("tells the page's errors, console and failed requests, without headers", { skip: NO_AGENT_BROWSER }, async () => {
	await using pages = await site({
		"/": `<script>
			console.warn("low stock");
			fetch("/missing", { headers: { authorization: "SECRET" } });
			setTimeout(() => cart.remove());
		</script>`,
	});

	const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		await b.open({ url: "${pages.url}/" });
		await b.wait({ ms: 300 });
		const { requests } = await b.requests({ failed: true, url: "missing" });
		const logs = await b.logs({ clear: true });
		return { requests, logs, after: await b.logs({}) };
	`);

	assert.deepEqual(answer["requests"], [{ method: "GET", url: `${pages.url}/missing`, type: "Fetch", status: 404 }]);
	const logs = answer["logs"] as { errors: string[]; console: { type: string; text: string }[] };
	assert.match(logs.errors.join("\n"), /cart is not defined/);
	assert.ok(logs.console.some(({ type, text }) => type === "warning" && text === "low stock"));
	assert.deepEqual(answer["after"], { errors: [], console: [] });
	assert.doesNotMatch(JSON.stringify(answer), /SECRET/);
});

it(
	"chooses from a list, hovers, scrolls and uploads only the session's own files",
	{ skip: NO_AGENT_BROWSER },
	async () => {
		assert.ok(t);
		await writeFile(join(t.home, "report.txt"), "report");

		await using pages = await site({
			"/": `<select><option value=n>Newest</option><option value=o>Oldest</option></select>
			<b onmouseover="this.textContent='hint'">?</b><input type=file><div style="height:4000px"></div><i>end</i>`,
		});

		const answer = await script(`
		const b = tools.pedroklein__browser__tools;
		await b.open({ url: "${pages.url}/" });
		await b.select({ target: "select", options: ["Oldest"] });
		await b.hover({ target: "b" });
		const { content } = await b.read({});
		await b.scroll({ target: "i" });
		await b.scroll({ by: -100 });
		await b.upload({ target: "input", paths: [${JSON.stringify(join(t.home, "report.txt"))}] });
		const refused = await b.upload({ target: "input", paths: ["/etc/hosts"] }).then(() => "sent", String);
		return { content, refused };
	`);

		assert.match(String(answer["content"]), /hint/);
		assert.match(String(answer["refused"]), /not in the session's folder/);
		assert.ok(h);

		const state = [
			"--session",
			`pi-${h.workspace}`,
			"--json",
			"eval",
			"[scrollY > 1000, document.querySelector('input').files[0]?.name, document.querySelector('select').value]",
		];

		const { data } = JSON.parse(execFileSync("agent-browser", state, { encoding: "utf8" })) as {
			data: { result: unknown };
		};

		assert.deepEqual(data.result, [true, "report.txt", "o"]);
	},
);

it(
	"waits while a person drives the browser, and goes on once they hand it back",
	{ skip: NO_AGENT_BROWSER },
	async () => {
		assert.ok(t && h);
		const session = h.workspace as SessionId;
		const link = await t.client(await owner(t, context), context);

		const driver = await link.root(async (ctx) => {
			const view = await ctx.get(BrowserView, { session, conversation: MAIN });
			await view.take({}, ctx);

			return view.driver.value;
		}, context);

		assert.notEqual(driver, null);

		let done = false;

		const browsing = script(
			`return await tools.pedroklein__browser__tools__open({ url: ${JSON.stringify(PAGE)} });`,
		).then((answer) => {
			done = true;

			return answer;
		});

		await new Promise((resolve) => setTimeout(resolve, 1500));
		assert.equal(done, false);

		await link.root(
			async (ctx) => (await ctx.get(BrowserView, { session, conversation: MAIN })).handBack({}, ctx),
			context,
		);

		assert.equal((await browsing)["title"], "Form");
	},
);

it(
	"signs out when the browser closes, unless the switch is off; on again, it forgets what was kept",
	{ skip: NO_AGENT_BROWSER },
	async () => {
		await using pages = await site({
			"/in": "<script>document.cookie = 'who=ann'; localStorage.setItem('cart', 'tea')</script>",
			"/": "<p></p><script>document.querySelector('p').textContent = document.cookie + '/' + localStorage.getItem('cart')</script>",
		});

		const again = async () => {
			const { content } = await script(`
				const b = tools.pedroklein__browser__tools;
				await b.open({ url: "${pages.url}/in" });
				await b.close({});
				await b.open({ url: "${pages.url}/" });
				const { content } = await b.read({});
				await b.close({});
				return { content };
			`);

			return String(content).trim();
		};

		assert.equal(await again(), "/null");
		await signsOut(false);
		assert.equal(await again(), "who=ann/tea");
		await signsOut(true);
		assert.equal(await again(), "/null");
		await signsOut(false);

		const kept = await script(`
			const b = tools.pedroklein__browser__tools;
			await b.open({ url: "${pages.url}/" });
			return await b.read({});
		`);

		assert.equal(String(kept["content"]).trim(), "/null");
		await signsOut(true);
	},
);

/** Turns the "Sign out when the browser closes" switch, as the owner does in Settings. */
async function signsOut(on: boolean): Promise<void> {
	assert.ok(t && h);
	const workspace = h.workspace;
	const link = await t.client(await owner(t, context), context);

	await link.root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace, kind: ToolsKind.name, from: "" });
		const listed = await list.watch(ctx);
		const [row] = listed.value.rows;
		await listed.stop();
		assert.ok(row);
		const thing = idOf(ToolsKind, row);
		assert.ok(thing);
		const switches = await ctx.get(ToolsKind.contract, { workspace, thing });
		await switches.switchTool?.({ tool: "signout", on }, ctx);
	}, context);
}

/** Chooses the browser app as the owner does in This Pi's settings; the apps installed. */
async function chooseApp(path: string | null): Promise<{ apps: readonly { name: string; path: string }[] }> {
	assert.ok(t);
	const link = await t.client(await owner(t, context), context);

	return link.root(async (ctx) => {
		const app = await ctx.get(BrowserApp, {});
		await app.choose({ path }, ctx);
		const apps = await app.installed.watch(ctx);
		await apps.stop();

		return { apps: apps.value };
	}, context);
}

/** Runs `code` as the agent's one script; what it returned. */
async function script(code: string): Promise<Record<string, unknown>> {
	assert.ok(h);

	h.respond([
		fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
		fauxAssistantMessage([fauxText("Done.")]),
	]);

	assert.equal((await h.ask("Browse.", context)).status, "done");
	const text = h.results().at(-1)?.text ?? "";

	return JSON.parse(text.slice(text.indexOf("{"))) as Record<string, unknown>;
}

function installed(): boolean {
	try {
		execFileSync("agent-browser", ["--version"], { stdio: "ignore" });

		return true;
	} catch {
		return false;
	}
}
