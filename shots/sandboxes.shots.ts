import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { callAnswer, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { Sandbox } from "../plugins/sandboxes/contract.ts";
import { Boxes } from "../plugins/sandboxes/src/kept.ts";
import { folderNamed, homeWith, PHONE, type Stage, stage, WINDOW } from "./stage.ts";

const CONTAINER_PARTS = fileURLToPath(new URL("../testing/container-parts/", import.meta.url));
const VIEW = { ...WINDOW, width: 1280, height: 760 };
const ASKED = "The basket is a cent off with three items. Find out why and fix it.";
const SAID = "Each line was rounded before adding. I round once, on the total, and added a test with three items.";
const SETUP = "apt-get update\napt-get install -y postgresql\ncorepack enable";

const FILES = {
	"src/basket.ts":
		"export const total = (lines: readonly number[]): number =>\n\tlines.map((line) => Math.round(line)).reduce((a, b) => a + b, 0);\n",
	"src/price.ts": "export const cents = (euros: number): number => euros * 100;\n",
};

const FIX = `
sed -i 's/lines.map.*/Math.round(lines.reduce((a, b) => a + b, 0));/' src/basket.ts
sed -i 's/euros \\* 100/Number((euros * 100).toFixed(4))/' src/price.ts
mkdir -p test
cat > test/rounding.test.ts <<'END'
import assert from "node:assert/strict";
import { it } from "node:test";
import { total } from "../src/basket.ts";

it("rounds the total once", () => {
	assert.equal(total([33.4, 33.4, 33.4]), 100);
});
END
git add . && git commit -qm "Round the basket total once"
`;

const git = (folder: string, ...args: readonly string[]): string =>
	execFileSync("git", args, { cwd: folder, encoding: "utf8" });

async function webshop(t: TestContext): Promise<string> {
	const folder = await folderNamed(t, "webshop");
	await mkdir(join(folder, "src"));
	await Promise.all(Object.entries(FILES).map(async ([path, text]) => writeFile(join(folder, path), text)));
	git(folder, "init", "-q", "-b", "main");
	git(folder, "config", "user.name", "Ana");
	git(folder, "config", "user.email", "ana@example.com");
	git(folder, "add", ".");
	git(folder, "commit", "-qm", "First");

	return folder;
}

/** Removes the containers and files of the throwaway Pi. */
function removeSandboxes(pi: string): void {
	const label = `label=pi-sandboxes.pi=${pi}`;
	const docker = (...args: readonly string[]): string => execFileSync("docker", args, { encoding: "utf8" }).trim();

	for (const [list, remove] of [
		[
			["ps", "--all", "--quiet"],
			["rm", "--force", "--volumes"],
		],
		[
			["volume", "ls", "--quiet"],
			["volume", "rm", "--force"],
		],
	] as const) {
		const found = docker(...list, "--filter", label);

		if (found !== "") {
			docker(...remove, ...found.split("\n"));
		}
	}
}

const pickRow = async ({ browser }: Stage, text: string): Promise<void> => {
	const row = `[...document.querySelectorAll('[role="option"]')].find((e) => e.innerText.trim().startsWith(${JSON.stringify(text)}))`;
	await browser.wait(row);
	await browser.evaluate(`${row}.click()`);
};

it("a session in a sandbox, from picking it to bringing its work back", async (t) => {
	const at = await stage(t, "sandboxes", { viewport: VIEW });

	t.after(() => {
		removeSandboxes(at.pi);
	});

	const { home } = await homeWith(at, "webshop", [callAnswer("bash", { command: FIX }), SAID], await webshop(t));
	await at.page.open(targetPath([at.pi, home], { kind: "workspace", workspace: home }));
	await at.press("[data-coding-start-change-folder]");
	await pickRow(at, "Sandbox");
	await at.reads("Folder on Sandbox");
	await at.browser.call("Input.insertText", { text: "/tmp/webshop" });
	await at.reads("Use /tmp/webshop");
	await at.shot("pick", '[role="dialog"]');
	await pickRow(at, "Use /tmp/webshop");
	await at.reads("at Sandbox");
	await at.say(ASKED, SAID);
	await at.press("[data-open-sandbox]");
	await at.reads("1 commit only the sandbox has");
	await at.shot("sandbox");
	await at.size({ ...PHONE, height: 700 });
	await at.shot("phone");
	await at.size(VIEW);
	await at.press("[data-bring-back]");
	await at.reads("Brought back to branch");
	await at.shot("brought", "[data-sandbox]");
});

it("what other plugins put in", async (t) => {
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

	t.after(() => {
		globalThis.containerParts = undefined;
	});

	const at = await stage(t, "sandboxes", { viewport: VIEW, more: [CONTAINER_PARTS] });

	t.after(() => {
		removeSandboxes(at.pi);
	});

	const { home } = await homeWith(at, "webshop", [callAnswer("bash", { command: "ls" }), SAID], await webshop(t));
	await at.page.open(targetPath([at.pi, home], { kind: "workspace", workspace: home }));
	await at.press("[data-coding-start-change-folder]");
	await pickRow(at, "Sandbox");
	await at.reads("Folder on Sandbox");
	await at.browser.call("Input.insertText", { text: "/tmp/webshop" });
	await pickRow(at, "Use /tmp/webshop");
	await at.reads("at Sandbox");
	await at.say(ASKED, SAID);
	await at.press("[data-open-sandbox]");
	await at.reads("Nothing to bring back");
	isDown = true;
	await at.page.server.host.root(async (ctx) => (await ctx.get(Boxes, {})).tend({ at: Date.now() }, ctx), context);
	await at.reads("trying again each minute");
	await at.shot("parts", "[data-sandbox]");
});

it("the settings", async (t) => {
	const at = await stage(t, "sandboxes", { viewport: { ...VIEW, width: 1100, height: 900 } });

	const thing = await at.page.server.host.root(async (ctx) => {
		const workspace = await (await ctx.get(Things, {})).pi({}, ctx);
		const { list } = await ctx.get(ThingsList, { workspace, kind: Sandbox.name, from: "" });

		return (await until(list, ({ rows }) => rows.length > 0, ctx)).rows[0]?.thing;
	}, context);

	if (thing === undefined) {
		throw new Error("No sandbox came with the plugin");
	}

	await at.page.open(targetPath([at.pi], { kind: "thing", workspace: at.pi, thing }, { kind: "settings" }));
	await at.type('textarea[aria-label="Setup"]', SETUP);
	await at.type('textarea[aria-label="Start"]', "service postgresql start");
	await at.type('textarea[aria-label="Also copy"]', ".env.test");
	await at.shot("settings");
});
