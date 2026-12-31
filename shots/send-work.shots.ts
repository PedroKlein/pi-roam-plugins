import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { testModelProvider } from "@earendil-works/pi-roam/v1/testing";
import { type FakeMac, fakeMac } from "../plugins/send-work/test/fake-mac.ts";
import { homeWith, PHONE, type Stage, stage, WINDOW } from "./stage.ts";

const BOX = "[data-box] textarea";
const PLACE_NOTES = fileURLToPath(new URL("../testing/place-notes/", import.meta.url));

const PLACES = [
	{
		name: "Side projects",
		about: "Tools",
		repo: "github.com/ana/zsh-prompt",
		answer: "The prompt shows the branch now.",
	},
	{ name: "Storefront", about: "The web shop", repo: "github.com/northwind/web-store", answer: "The totals add up." },
	{ name: "Payments", about: "Charges", repo: "github.com/northwind/payments-api", answer: "It retries three times." },
];

/** What the model that finds the place says: it can't tell the shop from the payments. */
const UNSURE = {
	place: 2,
	sure: false,
	why: "It has the checkout page",
	other: 1,
	otherWhy: "It answers the checkout",
};

interface Desk extends Stage {
	readonly mac: FakeMac;
	readonly write: (text: string) => Promise<void>;
}

/** Ana's page to send work from, on a stand-in for a Mac. */
async function desk(t: TestContext, height: number): Promise<Desk> {
	const mac = await fakeMac();
	const folder = await mkdtemp(join(tmpdir(), "send-work-shots-"));
	const notes = join(folder, "notes.json");
	process.env["PLACE_NOTES"] = notes;
	await writeFile(notes, "[]");
	const at = await stage(t, "send-work", { more: [PLACE_NOTES], viewport: { ...WINDOW, height } });

	t.after(async () => {
		await mac.close();
		await rm(folder, { recursive: true, force: true });
	});

	const { server, as } = at.page;

	await testModelProvider(
		server,
		{ workspace: at.pi, by: as, script: [JSON.stringify(UNSURE)], name: "Demo" },
		context,
	);

	const known = [];

	for (const { name, about, repo, answer } of PLACES) {
		const { home, session, open } = await homeWith(at, name, [answer]);
		known.push({ workspace: home, about, repos: [{ identity: repo, path: "" }] });

		if (name === "Storefront") {
			await open(await session("Checkout redesign"));
		}
	}

	await writeFile(notes, JSON.stringify(known));
	await at.press("[data-send-work-row]");
	await at.reads("What you send shows here");

	const write = async (text: string) => {
		await at.type(BOX, text);
	};

	return { ...at, mac, write };
}

async function sentSome({ write, press, reads, browser }: Desk): Promise<void> {
	for (const text of ["Show the branch in zsh-prompt.", "Round the totals in web-store."]) {
		await write(text);
		await press("[data-place] ~ [data-send]");
		await browser.wait(`document.querySelector("${BOX}").value === ""`);
	}

	await browser.wait(`document.querySelectorAll("[data-sent=sent]").length === 2`);
	await write("How do I undo my last commit but keep the changes?");
	await press("[data-box] footer button:nth-of-type(2)");
	await reads("Your choice");
	await press("[data-send]");
	await reads("24 hours left");
}

it("the page to send work from", async (t) => {
	const at = await desk(t, 700);
	await sentSome(at);
	await at.write("Retry failed charges three times in payments-api.");
	await at.reads("You named payments-api");
	await at.browser.wait(`document.querySelectorAll("[data-standing=working]").length === 0`);
	await at.shot("page");
});

it("the question which place is meant", async (t) => {
	const at = await desk(t, 480);
	await at.write("The checkout takes ten seconds. Find out why.");
	await at.reads("Which one do you mean?");
	await at.shot("which");
});

it("the microphone in a message box", async (t) => {
	const { mac, choose, press, shot, reads } = await desk(t, 560);
	await choose("Checkout redesign");
	await press("[data-mic]");
	const id = await mac.told("talk");
	await mac.says({ kind: "heard", id, text: "Yes, but only for guests, and write a test" });

	for (const level of [20, 45, 60, 90, 40, 70, 95, 60, 30, 55, 80, 50, 75, 35, 60, 25]) {
		await mac.says({ kind: "heard", id, level });
	}

	await reads("and write a test");
	await shot("microphone");
	await mac.says({ kind: "ended", id, text: "Yes, but only for guests, and write a test" });
});

it("the settings", async (t) => {
	const { browser, press, reads, shot, page } = await desk(t, 720);
	const path = await browser.evaluate<string>("location.pathname");
	await page.open(`${path}?modal=pi.chrome.me/preferences`);
	await reads("Choose a model");
	await press("[data-shortcut]");
	await browser.evaluate(`document.activeElement.blur()`);
	await shot("settings");
});

it("on a phone", async (t) => {
	const at = await desk(t, 700);
	await sentSome(at);
	await at.size(PHONE);
	await at.browser.colorScheme("dark");
	await at.write("Retry failed charges three times in payments-api.");
	await at.reads("You named payments-api");
	await at.shot("phone");
});
