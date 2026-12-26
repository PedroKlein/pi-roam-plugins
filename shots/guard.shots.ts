import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { BACKGROUND_CONTEXT as context, idOf, PI_WORKSPACE, ThingsList, until } from "@earendil-works/pi-roam/v1";
import { callAnswer, targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { GuardKind } from "../plugins/guard/contract.ts";
import { folderNamed, type Home, homeWith, PHONE, type Stage, stage, WINDOW } from "./stage.ts";

const PUSH = "git fetch origin && git rebase origin/main && git push --force-with-lease origin feat/refunds";
const FIRST = "Rebase the refunds branch on main and push it, then clear out the old test data.";

const bash = (command: string): string => callAnswer("bash", { command });

async function guarded(t: TestContext, at: Stage, name: string, answers: readonly string[]): Promise<Home> {
	const folder = await folderNamed(t, name);
	await mkdir(join(folder, "fixtures"));

	return homeWith(at, name, answers, folder);
}

async function send({ browser }: Stage, text: string): Promise<void> {
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.type('[contenteditable="true"]', text);
	await browser.click('button[aria-label="Send"]');
}

it("the card, a denial, and what is allowed for a while", async (t) => {
	const at = await stage(t, "guard");
	const { shot, press, type, reads } = at;

	const { session, open } = await guarded(t, at, "payments-api", [
		bash(PUSH),
		bash("rm -rf fixtures"),
		"I left the old data where it is.",
	]);

	await open(await session("Refund endpoint"));
	await send(at, FIRST);
	await reads("Allow once");
	await shot("card");
	await press("[data-guard-session]");
	await press("[data-guard-confirm]");
	await reads("Recursive delete");
	await press("[data-guard-deny]");
	await type("[data-guard-note]", "Keep the refund fixtures, the tests read them.");
	await shot("deny");
	await press("[data-guard-confirm]");
	await reads("I left the old data where it is.");
	await press("[data-guard-passes-chip]");
	await shot("allowed");
});

it("commands of several sessions in the Inbox", async (t) => {
	const at = await stage(t, "guard");
	const { browser, shot } = at;

	for (const [project, name, text, command] of [
		["storefront", "Release 2.4", "Release it.", "npm publish --access public"],
		[
			"orders-db",
			"Clean up old carts",
			"Drop the carts nobody came back for.",
			`psql shop -c "DELETE FROM carts WHERE age > 90"`,
		],
		["payments-api", "Refund endpoint", FIRST, PUSH],
	] as const) {
		const { session, open } = await guarded(t, at, project, [bash(command), "Done."]);
		await open(await session(name));
		await send(at, text);
		await browser.wait(`document.querySelector("[data-guard-command]")`);
	}

	await browser.evaluate(
		`[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.ariaLabel ?? "")).click()`,
	);

	const row = `[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Replaces commits"))`;
	await browser.wait(row);
	await browser.evaluate(`${row}.click()`);
	await browser.wait(`document.querySelector("[data-guard-once]")`);
	await shot("inbox");
});

it("the card on a phone", async (t) => {
	const at = await stage(t, "guard");
	const { session, open } = await guarded(t, at, "shop-api", [bash(PUSH), "Done."]);
	await open(await session("Refund endpoint"));
	await send(at, FIRST);
	await at.reads("Allow once");
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.shot("phone");
});

it("the rules in Settings", async (t) => {
	const at = await stage(t, "guard", { viewport: { ...WINDOW, height: 1130 } });

	const thing = await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: GuardKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the Guard", ctx))).rows;

		return row === undefined ? undefined : idOf(GuardKind, row);
	}, context);

	if (thing === undefined) {
		throw new Error("no Guard came with the plugin");
	}

	await at.page.open(targetPath([at.pi], { kind: "thing", workspace: at.pi, thing }));
	await at.type("[data-guard-try]", "git push origin +main");
	await at.reads("Asks you first", "[data-guard-verdict]");
	await at.shot("rules");
});
