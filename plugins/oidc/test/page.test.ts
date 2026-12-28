// The pages in a browser: signing in and coming back, being refused, and what the owner sees.
import assert from "node:assert/strict";
import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	SIGN_IN_STORAGE,
	sleep,
	ThingsList,
	until,
} from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { BROWSER_SKIP, Browser, DESKTOP, targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { OidcSettings } from "../contract.ts";
import type { FakeProvider } from "./provider.ts";
import { eventually, providerOf, type Roam, roamWith } from "./roam.ts";

interface Page {
	readonly browser: Browser;
	readonly wait: (condition: string) => Promise<void>;
	readonly press: (label: string) => Promise<void>;
	readonly reads: (text: string) => Promise<void>;
	/** Goes to a path without waiting for that very page: a browser that isn't signed in ends up elsewhere. */
	readonly visit: (path: string) => Promise<void>;
}

async function pageOf(t: TestContext, { origin }: Roam): Promise<Page> {
	const browser = await Browser.start();
	t.after(async () => browser.close());
	await browser.size(DESKTOP);
	await browser.open(`${origin}/_pi-roam/signed-in`);

	/** Fails with what the page shows instead, since the browser itself waits without end. */
	const wait = async (condition: string): Promise<void> => {
		const shows = async (): Promise<unknown> => browser.evaluate(`location.href + "\\n" + document.body.innerText`);

		const late = sleep(15_000, context).then(async () =>
			assert.fail(`${condition}, but the page shows ${String(await shows())}`),
		);

		await Promise.race([browser.wait(condition), late]);
	};

	const found = (label: string): string =>
		`[...document.querySelectorAll("button, a, [role=button]")].find((e) => e.checkVisibility() && (e.innerText.includes(${JSON.stringify(label)}) || e.ariaLabel === ${JSON.stringify(label)}))`;

	return {
		browser,
		wait,
		press: async (label) => {
			await wait(`document.readyState === "complete" && ${found(label)}`);
			await browser.evaluate(`void ${found(label)}.click()`);
		},
		reads: async (text) => wait(`document.body.innerText.includes(${JSON.stringify(text)})`),
		visit: async (path) => {
			await browser.evaluate(`void setTimeout(() => location.assign(${JSON.stringify(path)}))`);
		},
	};
}

async function openAsOwner(roam: Roam, { browser }: Page, path: string): Promise<void> {
	const { person } = roam.owner;

	const { token } = await roam.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ person, name: "Pat", provider: "owner", subject: "owner", label: "", kind: "browser" },
			ctx,
		),
	);

	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${roam.origin}${path}`);
}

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
