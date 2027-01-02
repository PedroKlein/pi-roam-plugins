// What the owner sees and presses: the list, the line in a session with its pane, and the clean-up.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BROWSER_SKIP, DESKTOP, PHONE, SHOTS, targetPath, type Viewport } from "@earendil-works/pi-roam/v1/testing";
import {
	askedOf,
	checks,
	look,
	MERGED,
	must,
	newWorld,
	onGitHub,
	pull,
	talkWhen,
	urlOf,
	type World,
	work,
} from "./world.ts";

let w: World | undefined;

afterEach(async () => {
	await w?.close();
	w = undefined;
});

const comment = { author: { login: "rui" }, path: "retry.ts", line: 48, bodyText: "Should we stop after five tries?" };

const COMMENTS = {
	reviewThreads: {
		nodes: [
			{ isResolved: false, comments: { nodes: [{ ...comment, url: `${urlOf(143)}#r1` }] } },
			{ isResolved: true, comments: { nodes: [{ ...comment, url: `${urlOf(143)}#r2` }] } },
		],
	},
};

const APPROVED = {
	reviewDecision: "APPROVED",
	latestReviews: { nodes: [{ state: "APPROVED", author: { login: "rui" } }] },
};

async function busyDay(viewport: Viewport) {
	const here = await newWorld(viewport);
	w = here;
	const retry = await work(here, "Retry failed payments", "retry", ["Fixed the import."]);
	const checkout = await work(here, "Checkout redesign", "checkout");
	const sort = await work(here, "Search by price", "sort");
	const login = await work(here, "Login sessions", "login");
	const backup = await work(here, "Backup job", "backup");
	const images = await work(here, "Image sizes", "images");
	await writeFile(join(images.folder, "notes.txt"), "not committed");

	const open = [
		pull(142, retry, {
			...checks({ lint: "FAILURE", test: "FAILURE", build: "SUCCESS", types: "SUCCESS" }),
			title: "Retry failed payments",
		}),
		pull(139, checkout, { ...APPROVED, title: "One page for checkout" }),
		pull(143, sort, { ...COMMENTS, title: "Sort results by price" }),
		pull(140, login, { ...checks({ test: "" }), title: "Keep logins after a restart" }),
	];

	const old = [
		pull(137, backup, { title: "Nightly backup job" }),
		pull(131, images, { title: "Smaller product images" }),
	];

	await onGitHub(here, ...open, ...old);
	await look(here);

	await onGitHub(
		here,
		...open,
		pull(137, backup, { ...MERGED, title: "Nightly backup job" }),
		pull(131, images, { ...MERGED, title: "Smaller product images" }),
	);

	const page = must(here.page);
	await page.open(targetPath([here.pi], { kind: "workspace", workspace: here.pi }));
	const { browser } = page;
	await browser.evaluate(`history.pushState(null, "", location.pathname + "?modal=pedroklein.pull-requests.list")`);
	await browser.wait(`document.querySelector("[data-pull='137'] [data-standing=merged]") !== null`);

	return { here, browser, retry, backup, images };
}

it("lists what needs the owner first, and has Pi fix, merges and cleans up", { skip: BROWSER_SKIP }, async () => {
	const { here, browser, retry, backup, images } = await busyDay(DESKTOP);
	await must(here.page).open(targetPath([here.pi], { kind: "workspace", workspace: here.pi }));
	await browser.wait(`document.querySelector("[data-pulls-row]")?.innerText.includes("3")`);
	await browser.click("[data-pulls-row]");
	await browser.wait(`document.querySelector("[data-pulls]") !== null`);
	await browser.screenshot(join(SHOTS, "pulls-list.png"));

	assert.deepEqual(
		await browser.evaluate(`[...document.querySelectorAll("[data-pull]")].map((row) => row.dataset.pull)`),
		["142", "139", "143", "140", "137", "131"],
	);

	await browser.click("[data-pull='142'] [data-pull-next=fix]");
	await talkWhen(here, retry.session, (talk) => talk.includes("Fixed the import."));
	await browser.wait(`document.querySelector("[data-pull='142'] [data-pull-next]") === null`);
	await browser.click("[data-pull='139'] [data-pull-next=merge]");
	await browser.wait(`document.querySelector("[data-pull='139'] [aria-busy=true]") === null`);
	assert.match(await askedOf(here), /pr merge .*139 --squash/);

	await browser.click("[data-clean-up]");
	await browser.wait(`document.querySelectorAll("[data-keeps]").length === 2`);
	await browser.screenshot(join(SHOTS, "pulls-clean-up.png"));
	await browser.click("[data-clean]");
	await browser.wait(`document.querySelector("[data-cleaning]") === null`);
	assert.equal(existsSync(backup.folder), false);
	assert.equal(existsSync(images.folder), true);
	assert.deepEqual(browser.errors, []);
});

it("shows in the session what fails, and lets Pi fix it by itself", { skip: BROWSER_SKIP }, async () => {
	const { here, browser, retry } = await busyDay(DESKTOP);

	await must(here.page).open(
		targetPath([here.pi, here.place, retry.session], { kind: "workspace", workspace: retry.session }),
	);

	await browser.wait(`document.querySelector("[data-pull-line]")?.innerText.includes("2 checks failed")`);
	await browser.click("[data-pull-line] button");
	await browser.wait(`document.querySelectorAll("[data-check=failed]").length === 2`);
	await browser.screenshot(join(SHOTS, "pulls-session.png"));
	await browser.click("[data-pull-auto]");
	await browser.wait(`document.querySelector("[data-pull-line]")?.innerText.includes("Pi is on it")`);
	await talkWhen(here, retry.session, (talk) => talk.includes("Fixed the import."));
	// Pi Roam's own model picker warns of these when a run starts while its page is new.
	const own = browser.errors.filter((error) => !/reads "(models|providerName)"/.test(error));
	assert.deepEqual(own, []);
});

it("fits a phone", { skip: BROWSER_SKIP }, async () => {
	const { browser } = await busyDay(PHONE);
	await browser.screenshot(join(SHOTS, "pulls-phone.png"));
	assert.equal(await browser.evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
});
