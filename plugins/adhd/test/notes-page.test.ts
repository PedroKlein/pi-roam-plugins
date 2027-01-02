// Notes as a person meets them: kept with Later, shown above the message box, minimized, offered once the agent is
// done, sent, and all of them in their tab.
import assert from "node:assert/strict";
import { join } from "node:path";
import { afterEach, it } from "node:test";
import { BROWSER_SKIP, DESKTOP, SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { chatting, here, leave, MAIN_BOX, press, reads, SECOND } from "./chatting.ts";

const NEXT = "[data-later-strip] [data-first]";

afterEach(leave);

it("offers the first message once the agent is done, also minimized", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP);
	const first = async () => browser.evaluate<string>(`document.querySelector("${NEXT}").dataset.first`);
	await later("Write ADRs for the session table.");
	await later("Check the login flow on staging.");
	await reads(NEXT, "Write ADRs for the session table.");
	await reads("[data-later-strip]", "Check the login flow on staging.");
	assert.equal(await first(), "");
	assert.equal(await browser.evaluate<number>(`document.querySelectorAll("[data-transcript-user]").length`), 1);

	await browser.click('[aria-label="Minimize"]');
	await reads("[data-later-line]", "Write ADRs for the session table.");
	await browser.wait(`document.querySelector('[data-later-line] [aria-label="2 messages"]')`);
	await browser.type(MAIN_BOX, "Expire them too.");
	await browser.click('button[aria-label="Send"]');
	await reads("[data-transcript-answer]", SECOND);
	await reads("[data-later-line=up]", "Pi is done");
	await browser.screenshot(join(SHOTS, "notes-line.png"));
	await browser.click("[data-later-line]");
	await reads(NEXT, "Pi is done. You wanted this next:");
	await browser.screenshot(join(SHOTS, "notes-done.png"));
	await press("Not yet", NEXT);
	await browser.wait(`document.querySelector("${NEXT}").dataset.first === ""`);

	await browser.click("[data-later-send]");
	await reads("[data-transcript-user]", "Write ADRs for the session table.");
	await reads(NEXT, "Check the login flow on staging.");
	await press("Edit", NEXT);
	await reads(MAIN_BOX, "Check the login flow on staging.");
	await browser.wait(`document.querySelector("[data-later-strip]") === null`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it("shows all of them in a tab, with notes for the person alone", { skip: BROWSER_SKIP }, async () => {
	const { browser, server } = await chatting(DESKTOP);
	await later("Write ADRs for the session table.");
	await later("Check the login flow on staging.");
	await later("Update the deploy notes.");
	await browser.click("[data-later-all]");
	await reads("[data-notes]", "Update the deploy notes.");
	await browser.size({ ...DESKTOP, height: 420 });

	await browser.wait(
		`document.querySelector("[data-notes] form").getBoundingClientRect().bottom <= window.innerHeight`,
	);

	await browser.type("[data-write-note]", "Ask Rui who owns the staging database");
	await press("Add", "[data-notes]");
	await reads("[data-notes] [data-note=note]", "Ask Rui who owns the staging database");
	await reads("[data-later-strip] [data-note=note]", "Ask Rui who owns the staging database");
	await browser.size(DESKTOP);
	await browser.screenshot(join(SHOTS, "notes-tab.png"));

	await browser.click('[data-notes] [aria-label="More for Update the deploy notes."]');
	await press("Turn into a note for me", "body", "[role=menuitem]");
	await reads("[data-notes] [data-note=note]", "Update the deploy notes.");

	await browser.click('[data-notes] [aria-label="More for Check the login flow on staging."]');
	await press("Remove", "body", "[role=menuitem]");
	await reads("[data-later-all]", "All 3");
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(server.errors, []);
});

it(
	"moves a note to the Desk, gets it done there, and starts a session with another",
	{ skip: BROWSER_SKIP },
	async () => {
		const { browser, server } = await chatting(DESKTOP);
		await later("Update the deploy notes.");
		await browser.click('[aria-label="More for Update the deploy notes."]');
		await press("Move to Todo", "body", "[role=menuitem]");
		await browser.wait(`document.querySelector("[data-later-strip]") === null`);
		await reads("[data-desk-row]", "1");

		await browser.click("[data-desk-row]");
		await reads("[data-todo]", "From Login sessions, in Shop");
		await browser.type("[data-desk-write]", "Renew the certificate");
		await browser.click('[data-desk] [aria-label="Add"]');
		await reads('[data-unsorted=""]', "Renew the certificate");
		await press("Todo", "[data-unsorted]");
		await reads("[data-todo]", "Renew the certificate");

		await browser.click('[aria-label="More for Update the deploy notes."]');
		await press("Make it Now", "body", "[role=menuitem]");
		await reads("[data-now]", "Update the deploy notes.");
		await browser.screenshot(join(SHOTS, "desk.png"));
		await browser.click('[data-now] [aria-label="Done: Update the deploy notes."]');
		await browser.wait(`document.querySelector("[data-now]") === null`);
		await browser.click("[data-desk] summary");
		await reads("[data-todo=done]", "Update the deploy notes.");
		await reads("[data-desk-row]", "1");

		await browser.click('[aria-label="More for Renew the certificate"]');
		await press("Start a session with it", "body", "[role=menuitem]");
		await browser.click("[data-side-go]");
		await reads("[data-transcript-user]", "Renew the certificate");
		await browser.wait(`document.querySelector("[data-desk]") === null`);
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	},
);

async function later(text: string): Promise<void> {
	await here().browser.type(MAIN_BOX, text);
	await here().browser.click("[data-later]");
	await reads("[data-later-strip]", "Later");
	await here().browser.wait(`document.querySelector(${JSON.stringify(MAIN_BOX)}).innerText.trim() === ""`);
}
