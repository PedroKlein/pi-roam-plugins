import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { targetPath } from "@earendil-works/pi-roam/v1/testing";
import {
	checks,
	look,
	MERGED,
	onGitHub,
	pull,
	type Work,
	type World,
	work,
	worldOn,
} from "../plugins/pull-requests/test/world.ts";
import { type Stage, stage, WINDOW } from "./stage.ts";

const LIST = `history.pushState(null, "", location.pathname + "?modal=pedroklein.pull-requests.list")`;

const comment = (login: string, line: number, bodyText: string) => ({
	isResolved: false,
	comments: { nodes: [{ author: { login }, path: "retry.ts", line, bodyText, url: `https://github.com/#${login}` }] },
});

const COMMENTS = {
	reviewThreads: {
		nodes: [
			comment("rui", 48, "Should we stop after five tries?"),
			comment("marta", 12, "Can we log which card failed?"),
		],
	},
};

const APPROVED = {
	reviewDecision: "APPROVED",
	latestReviews: { nodes: [{ state: "APPROVED", author: { login: "rui" } }] },
};

const FAILED = checks(
	{ lint: "FAILURE", test: "FAILURE", build: "SUCCESS", types: "SUCCESS", size: "SUCCESS" },
	{ lint: "An unused import in retry.ts", test: "1 of 212 failed: waits longer after each try" },
);

/** Ana's Pi with five sessions that each opened a pull request. */
async function day(t: TestContext, height: number): Promise<Stage & { readonly w: World; readonly retry: Work }> {
	const at = await stage(t, "pull-requests", { viewport: { ...WINDOW, height } });
	const w = await worldOn(at.page.server, at.page.as, at.page);
	t.after(async () => w.close());
	const retry = await work(w, "Retry payments", "retry", ["The pull request is open."]);
	const checkout = await work(w, "Checkout redesign", "checkout");
	const sort = await work(w, "Search by price", "sort");
	const backup = await work(w, "Backup job", "backup");
	const images = await work(w, "Image sizes", "images");
	await writeFile(join(images.folder, "notes.txt"), "not committed");

	const open = [
		pull(142, retry, { ...FAILED, ...COMMENTS, title: "Retry failed payments" }),
		pull(139, checkout, { ...APPROVED, title: "One page for checkout" }),
		pull(143, sort, { ...COMMENTS, title: "Sort results by price" }),
	];

	const merged = (change: object) => [
		pull(137, backup, { ...change, title: "Nightly backup job" }),
		pull(131, images, { ...change, title: "Smaller product images" }),
	];

	await onGitHub(w, ...open, ...merged({}));
	await look(w);
	await onGitHub(w, ...open, ...merged({ ...MERGED, mergedAt: new Date().toISOString() }));
	await look(w);

	const path = targetPath([w.pi, w.place, retry.session], { kind: "workspace", workspace: retry.session });
	await at.page.open(path);
	await at.browser.wait(`document.querySelector("[data-pull-line]") !== null`);

	return { ...at, w, retry };
}

it("the list", async (t) => {
	const { browser, reads, shot } = await day(t, 760);
	await browser.evaluate(LIST);
	await reads("Merged today");
	await shot("list");
});

it("the clean-up", async (t) => {
	const { browser, reads, press, shot } = await day(t, 760);
	await browser.evaluate(LIST);
	await reads("Merged today");
	await press("[data-clean-up]");
	await reads("Clean up 1");
	await shot("clean-up");
});

it("a session", async (t) => {
	const { say, press, reads, shot } = await day(t, 760);
	await say("Retry payments that fail because the bank is slow. Open a pull request when it works.", "is open.");
	await press("[data-pull-line] button");
	await reads("Should we stop after five tries?");
	await shot("session");
});
