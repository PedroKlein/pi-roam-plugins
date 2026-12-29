// Writes `src/roam-pages.generated.ts`: Pi Roam's own pages as a plugin's part is shown on them, without their styles,
// which come from the Pi Roam that shows them. Taken from a throwaway one with made-up names. Run it for each new one:
// PI_ROAM_BROWSER_TESTS=1 node --import @earendil-works/pi-roam/v1/testing/register --test scripts/mockups/roam-pages.ts
import { readFileSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { fileURLToPath } from "node:url";
import { callAnswer, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { homeWith, PHONE, stage } from "../../shots/stage.ts";

const at = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

const { version } = JSON.parse(readFileSync(at("../../node_modules/@earendil-works/pi-roam/package.json"), "utf8")) as {
	version: string;
};

/** Stands where the mockup's name goes. */
const NAME = "MOCKUPNAME";
const ANSWER = "It has a tab of its own now, beside our chat.";

const make = `const { mockup } = await tools.pedroklein__mockups__mockup__make({ title: "${NAME}" });
await tools.pi__things__workspace__open({ thing: mockup });`;

/** The page's markup with an empty slot in the place of `slot`, and nothing that names this one Pi Roam's things. */
const taken = (slot: string): string => `(() => {
	const body = document.body.cloneNode(true);
	const found = [...document.body.querySelectorAll("*")].indexOf(${slot});
	const mark = Object.assign(document.createElement("div"), { id: "mockup-slot" });
	[...body.querySelectorAll("*")][found].replaceWith(mark);
	body.querySelector("[data-mockup-card]")?.closest("[data-row-key]")?.remove();
	body.querySelectorAll("script, link, style, noscript, iframe").forEach((each) => each.remove());
	for (const each of body.querySelectorAll("*")) {
		for (const { name, value } of [...each.attributes]) {
			if (/^(on|href$|id$|for$|name$|title$|aria-(controls|labelledby|describedby|haspopup)$|data-base-ui)/.test(name) && value !== "mockup-slot") each.removeAttribute(name);
			else if (/[0-9a-f]{8}-|[{]/.test(value)) each.setAttribute(name, "");
			else if (name === "tabindex") each.removeAttribute(name);
		}
	}
	return ('<html class="' + document.documentElement.className + '"><body>' + body.innerHTML).replaceAll(/<!--[^]*?-->/g, "").replaceAll("faux-1", "Your model").replaceAll(/[(](Faux|Demo)[)]/g, "");
})()`;

it("takes Pi Roam's pages", async (t) => {
	const here = await stage(t, "mockups", { viewport: { width: 1280, height: 860, phone: false } });
	const { browser, say, pi } = here;
	const folder = await mkdtemp(join(tmpdir(), "webshop-"));
	const answers = [callAnswer("codemode", { code: make }), ANSWER];
	const { home, session, open } = await homeWith(here, "Webshop", answers, folder);
	await session("Faster search");
	await session("Order emails");
	const main = await session("The plugin's tab");
	const small = `document.querySelector("[data-mockup]")`;
	const pages: Record<string, string> = {};

	const take = async (name: string, slot: string): Promise<void> => {
		await browser.wait(slot);
		await new Promise((done) => setTimeout(done, 800));
		pages[name] = String(await browser.evaluate(taken(slot)));
	};

	await open(main);
	await say("Show me the plugin.", ANSWER);
	await take("session", small);

	await here.page.open(targetPath([pi, home], { kind: "workspace", workspace: home }));
	await take(
		"list",
		`[...document.querySelectorAll("button, a")].find((each) => each.textContent.trim() === "Show me around")`,
	);

	await browser.call("Emulation.setTouchEmulationEnabled", { enabled: true });
	await here.size(PHONE);
	await open(main);
	await browser.wait(`document.querySelector('[contenteditable="true"]')`);
	await browser.wait(`document.querySelector('[data-coding-app="phone"]')`);
	await browser.evaluate(`document.body.append(Object.assign(document.createElement("i"), { id: "nowhere" }))`);
	await take("phoneChat", `document.querySelector("#nowhere")`);
	await browser.evaluate(`document.querySelector("#nowhere").remove()`);
	await here.choose(NAME);
	await take("phone", small);

	writeFileSync(
		at("../../plugins/mockups/src/roam-pages.generated.ts"),
		`// Made by scripts/mockups/roam-pages.ts from Pi Roam ${version}. Don't change it by hand.
export const ROAM_PAGES = ${JSON.stringify(pages, null, "\t")} as const;
`,
	);
});
