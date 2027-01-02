// The browser's own controls in the pane: what the agent did, and a person's use of the address, the history, the tabs
// and the window's size.
import assert from "node:assert/strict";
import { join } from "node:path";
import { it } from "node:test";
import { SHOTS } from "@earendil-works/pi-roam/v1/testing";
import { browsing, hangingSite, PAGE_SKIP, site, TOOLS, until } from "./browsing.ts";

const PAGES = {
	"/": `<title>Products</title><h1>Products</h1>`,
	"/orders": `<title>Orders</title><h1>Orders</h1><button onclick="cart.remove()">Delete order</button><input aria-label="Coupon">`,
};

it("opens by itself with what the agent did, where it clicked and the page's errors", { skip: PAGE_SKIP }, async () => {
	await using pages = await site(PAGES);
	await using at = await browsing([
		[
			`await ${TOOLS}.open({ url: "${pages.url}/" }); return await ${TOOLS}.tab({ action: "new", url: "${pages.url}/orders" })`,
			"Both are open.",
		],
		[
			`const b = ${TOOLS}; await b.snapshot({}); await b.fill({ target: "input", text: "SECRET" });
			await b.click({ target: "@e2" }); return 1`,
			"It fails.",
		],
	]);
	const { browser, say, steps, tabs } = at;
	await say("Open both.", "Both are open.");
	await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth === 1280`);
	await until(async () => (await tabs()).join() === "Products,Orders");
	await say("Delete it.", "It fails.");
	await browser.wait(`document.querySelector("[data-browser-mark]")?.innerText === "Clicked"`);

	const cutOff = await browser.evaluate<number>(`(() => {
		const left = (selector) => document.querySelector(selector).getBoundingClientRect().left;
		return left("[data-browser-pane] img") - left("[data-browser-mark] span");
	})()`);

	await browser.screenshot(join(SHOTS, "browser-steps.png"));
	assert.ok(cutOff <= 0, `the mark's label starts ${String(cutOff)}px outside the page`);
	await until(async () => (await steps()).length === 5);

	assert.deepEqual(await steps(), [
		"Opened Products",
		`Opened ${pages.url}/orders`,
		"Filled “input”",
		"Clicked “Delete order”",
		"Page error: ReferenceError: cart is not defined",
	]);

	assert.equal(await browser.evaluate(`document.body.innerText.includes("Filled “SECRET")`), false);
	assert.deepEqual(browser.errors, []);
});

it("lets a person open a page, go back, use tabs and size the window", { skip: PAGE_SKIP }, async () => {
	await using pages = await site(PAGES);
	await using at = await browsing([]);
	const { browser, look, openPane, press, address, tabs } = at;
	const host = pages.url.replace("http://", "");
	await openPane();
	await browser.wait(`document.querySelector("[data-browser-empty=none]")`);
	await address(`${host}/`);
	await until(async () => (await tabs()).join() === "Products");
	assert.equal(look("eval", "innerWidth + 'x' + innerHeight")["result"], "1280x800");

	await press("Take control");
	await browser.wait(`document.querySelector("[data-browser-pane] textarea:enabled")`);
	await address(`${host}/orders`);
	await until(async () => (await tabs()).join() === "Orders");
	await press("Back");
	await until(async () => (await tabs()).join() === "Products");
	await press("New tab");
	await until(async () => (await tabs()).join() === "Products,New tab");
	await press("Products");
	await until(() => look("get", "url")["url"] === `${pages.url}/`);
	await press("Close Products");
	await until(async () => (await tabs()).join() === "New tab");

	await press("Window size: Desktop 1280");
	const phone = `[...document.querySelectorAll("[role=menuitem]")].find((e) => e.textContent === "Phone 390")`;
	await browser.wait(phone);
	await browser.evaluate(`${phone}.click()`);
	await until(() => look("eval", "innerWidth + 'x' + innerHeight")["result"] === "390x844");
	await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth === 390`);
	await browser.screenshot(join(SHOTS, "browser-phone-size.png"));

	await press("Close New tab");
	await browser.wait(`document.querySelector("[data-browser-empty]")`);
	assert.deepEqual(browser.errors, []);
	assert.deepEqual(at.page.server.errors, []);
});

it(
	"opens the browser as a window, at its page and still signed in, for the person who has control",
	{ skip: PAGE_SKIP },
	async () => {
		await using pages = await site({
			"/": `<title>Sign in</title><script>document.cookie = "who=ann; path=/"</script><h1>Signed in</h1>`,
			"/account": `<title>Account</title><h1>Account</h1>`,
		});
		await using at = await browsing([]);
		const { browser, look, openPane, press, address, tabs } = at;
		const host = pages.url.replace("http://", "");
		await openPane();
		await browser.wait(`document.querySelector("[data-browser-empty=none]")`);
		await address(`${host}/`);
		await until(async () => (await tabs()).join() === "Sign in");
		assert.match(String(look("eval", "navigator.userAgent")["result"]), /Headless/);

		await press("Take control");
		await address(`${host}/account`);
		await until(async () => (await tabs()).join() === "Account");
		await browser.screenshot(join(SHOTS, "browser-window-button.png"));
		await press("Open in a window");

		// Asked while it starts again, agent-browser would start a headless one: wait until the pane's call is done.
		const back = `document.querySelector('[data-browser-pane] button[aria-label="Back"]')`;
		await browser.wait(`${back}?.disabled`);
		await browser.wait(`${back} && !${back}.disabled`);
		assert.doesNotMatch(String(look("eval", "navigator.userAgent")["result"]), /Headless/);
		await until(async () => (await tabs()).join() === "Account");
		assert.equal(look("get", "url")["url"], `${pages.url}/account`);
		assert.equal(look("eval", "document.cookie")["result"], "who=ann");
		await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth === 1280`);

		await browser.wait(
			`[...document.querySelectorAll("[data-browser-pane] button")].some((b) => b.textContent === "Hand back")`,
		);

		{
			await using hanging = await hangingSite();
			// A page that hangs may wait for the person at the window, to pick a certificate.
			await address(`${hanging.url}/`);

			await until(
				async () =>
					browser.evaluate<boolean>(
						`document.querySelector("[data-browser-pane]").innerText.includes("didn't answer in time")`,
					),
				40,
			);
		}

		assert.doesNotMatch(String(look("eval", "navigator.userAgent")["result"]), /Headless/);

		assert.deepEqual(browser.errors, []);
		assert.deepEqual(at.page.server.errors, []);
	},
);
