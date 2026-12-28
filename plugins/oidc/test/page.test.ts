// The pages in a browser: signing in and coming back, being refused, and what the owner sees.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	idOf,
	SIGN_IN_STORAGE,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { BROWSER_SKIP, targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { OidcSettings } from "../contract.ts";
import { bench, share } from "./bench.ts";
import { openAsOwner, pageOf } from "./page.ts";
import type { FakeProvider } from "./provider.ts";
import { eventually, providerOf, type Roam, roamWith } from "./roam.ts";

async function settingsPath(roam: Roam): Promise<string> {
	const thing = await roam.as(roam.owner, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: roam.pi, kind: OidcSettings.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the settings", ctx))).rows;

		return (row && idOf(OidcSettings, row)) ?? assert.fail();
	});

	return targetPath([roam.pi], { kind: "thing", workspace: roam.pi, thing }, { kind: "settings" });
}

const settings = (staff: FakeProvider, partners: FakeProvider, more = {}): unknown => ({
	providers: {
		staff: {
			title: "Example staff",
			issuer: staff.issuer,
			clientId: "roam",
			groups: { a: { name: "Platform", role: "viewer" } },
		},
		partners: { title: "Partners", issuer: partners.issuer, clientId: "roam", groups: { b: { name: "Reviewers" } } },
	},
	...more,
});

const people = { ana: { name: "Ana Souza", groups: ["a"] }, eve: { name: "Eve Martin", groups: ["other"] } };

void it(
	"signs in at a provider, comes back to the page, and offers the same provider later",
	{ skip: BROWSER_SKIP },
	async (t) => {
		const staff = await providerOf(t, people);
		const roam = await roamWith(t, settings(staff, staff, { signInHours: 8 / 3600 }));
		const { press, reads, visit, wait } = await pageOf(t, roam);
		await visit("/?here=1");
		await reads("Choose where your account is");
		await press("Partners");
		await press("Eve Martin");
		await reads("You can't use this server yet");
		await reads("Reviewers");
		await press("Use another account");
		await reads("Who are you?");
		assert.equal(staff.asked?.get("prompt"), "login");
		await visit(`${roam.origin}/?here=1`);
		await press("Example staff");
		await press("Ana Souza");
		await wait(`location.origin === ${JSON.stringify(roam.origin)} && location.search === "?here=1"`);
		await wait(`localStorage.getItem(${JSON.stringify(SIGN_IN_STORAGE)}) !== null`);
		await reads("yours has ended");
		await press("Continue with Example staff");
		await reads("Who are you?");
	},
);

void it("refuses an answer that this browser didn't ask for", { skip: BROWSER_SKIP }, async (t) => {
	const staff = await providerOf(t, people);
	const roam = await roamWith(t, settings(staff, staff));
	const { browser, reads, visit } = await pageOf(t, roam);
	await visit(`/_pi-roam/sign-in/oidc-staff/callback${await roam.answerOf("staff", "ana")}`);
	await reads("wasn't started in this browser");
	assert.equal(await browser.evaluate(`localStorage.getItem(${JSON.stringify(SIGN_IN_STORAGE)})`), null);
});

void it("shows owners the providers, and lets them add their account", { skip: BROWSER_SKIP }, async (t) => {
	const [staff, partners] = [
		await providerOf(t, { pat: { name: "Pat Lee", groups: ["a"] } }),
		await providerOf(t, {}),
	];

	partners.groupsAtUserinfo = true;
	const roam = await roamWith(t, settings(staff, partners));
	const page = await pageOf(t, roam);
	await openAsOwner(roam, page, await settingsPath(roam));
	await page.reads("Example staff");
	await page.reads("0 people");
	await page.press("Add an account");
	await page.reads("Add your account");
	await page.press("Example staff");
	await page.press("Pat Lee");
	await page.reads("Global Settings");
	await page.reads("Added: Example staff");
	assert.equal((await roam.personOf(staff, "staff", "pat")).person, roam.owner.person);
	await partners.close();
	assert.deepEqual(page.browser.errors, []);
});

void it(
	"explains itself where Roam offers invite links, only while a file sets it up",
	{ skip: BROWSER_SKIP },
	async (t) => {
		const staff = await providerOf(t, people);
		const roam = await roamWith(t, settings(staff, staff));
		const page = await pageOf(t, roam);

		await openAsOwner(
			roam,
			page,
			targetPath([roam.pi], { kind: "workspace", workspace: roam.pi }, { kind: "settings" }),
		);

		await page.press("Create link");
		await page.reads("People join by signing in");
		await roam.configure(undefined);

		await eventually(async () => {
			assert.equal((await fetch(`${roam.origin}/_pi-roam/invite/`)).status, 200);
		});

		await openAsOwner(
			roam,
			page,
			targetPath([roam.pi], { kind: "workspace", workspace: roam.pi }, { kind: "settings" }),
		);

		await page.press("Create link");
		await page.wait(`document.querySelector("[role=dialog]")`);
		assert.equal(await page.browser.evaluate(`document.body.innerText.includes("People join by signing in")`), false);
	},
);

void it(
	"warns in Share that agents can lose This device, and says so in a session where they did",
	{ skip: BROWSER_SKIP },
	async (t) => {
		const { roam, ben, project, session, agentWrites } = await bench(t, true);
		const own = await session(roam.owner, "Own");
		const workspace = own as string as WorkspaceId;

		await roam.as(roam.owner, async (ctx) => {
			await withTicks(await ctx.get(Workspace, { workspace }), "share")?.setPrivate({ private: true }, ctx);
		});

		assert.equal(await agentWrites(own, roam.owner), true);
		const page = await pageOf(t, roam);
		const at = [roam.pi, project, workspace];
		const [warning, loss] = ["Agents lose This device for good", "Agents here can't use This device"];

		const shows = async (text: string): Promise<unknown> =>
			page.browser.evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`);

		await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }, { kind: "settings" }));
		await page.reads(warning);
		await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }));
		await page.reads("That is all.");
		assert.equal(await shows(loss), false);
		await share(roam, workspace, { kind: "person", person: ben.person }, "participant");
		await page.reads(loss);
		await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }, { kind: "settings" }));
		await page.reads("Ben");
		assert.equal(await shows(warning), false, "there is nothing left to lose");
		assert.deepEqual(page.browser.errors, []);
	},
);

void it("says nothing about This device while the option is off", { skip: BROWSER_SKIP }, async (t) => {
	const { roam, project, session, agentWrites } = await bench(t, false);
	const open = await session(roam.owner, "Open");
	const workspace = open as string as WorkspaceId;
	assert.equal(await agentWrites(open, roam.owner), true);
	const page = await pageOf(t, roam);
	const at = [roam.pi, project, workspace];
	await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }));
	await page.reads("That is all.");
	assert.equal(await page.browser.evaluate(`document.body.innerText.includes("can't use This device")`), false);
	await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }, { kind: "settings" }));
	await page.reads("Ben");
	assert.equal(await page.browser.evaluate(`document.body.innerText.includes("Agents lose This device")`), false);
});
