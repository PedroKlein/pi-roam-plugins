import { spawnSync } from "node:child_process";
import { it, type TestContext } from "node:test";
import { site, TOOLS } from "../plugins/browser/test/browsing.ts";
import { homeWith, type Stage, script, stage, WINDOW } from "./stage.ts";

const WIDE = { ...WINDOW, width: 1360 };

/** The edge between the chat and the pane beside it. */
const SPLITTER = "[data-pane-divider]";

const STYLE = `<meta name="viewport" content="width=device-width"><style>
	body { margin: 0; font: 17px/1.5 system-ui, sans-serif; color: #1c2430; background: #f4f6f8; }
	header { display: flex; gap: 32px; align-items: center; padding: 18px 40px; background: #17324d; color: #fff; }
	header b { font-size: 22px; } header span { opacity: 0.8; }
	main { max-width: 1040px; margin: 36px auto; padding: 0 24px; }
	h1 { margin: 0 0 20px; font-size: 32px; }
	table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 10px; overflow: hidden; }
	th, td { padding: 16px 20px; text-align: left; border-bottom: 1px solid #e4e8ed; }
	button { padding: 9px 18px; border: 0; border-radius: 7px; background: #17324d; color: #fff; font: inherit; }
	td button { background: #fbe9e7; color: #a12a1c; }
	form { width: 400px; margin: 70px auto; padding: 36px; background: #fff; border-radius: 12px; }
	label { display: block; margin-bottom: 18px; } form button { width: 100%; }
	input { box-sizing: border-box; width: 100%; padding: 11px; border: 1px solid #b9c3cd; border-radius: 7px; font: inherit; }
</style>`;

const HEADER = `<header><b>Northwind</b><span>Orders</span><span>Products</span><span>Customers</span></header>`;

const ORDERS = [
	["1042", "Grace Hill", "3 items", "€ 84.00", "Paid"],
	["1041", "Omar Reyes", "1 item", "€ 19.50", "Refund asked"],
	["1040", "Li Wei", "5 items", "€ 212.90", "Shipped"],
	["1039", "Nora Beck", "2 items", "€ 47.00", "Shipped"],
] as const;

const PAGES = {
	"/orders": `<title>Orders</title>${STYLE}${HEADER}<main><h1>Orders</h1><table>
		<tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>State</th><th></th></tr>
		${ORDERS.map(([id, ...cells]) => `<tr><td>${id}</td>${cells.map((cell) => `<td>${cell}</td>`).join("")}<td><button id="refund-${id}" onclick="confirm('Refund order ${id}?')">Refund</button></td></tr>`).join("")}
		</table></main>`,
	"/products": `<title>Products</title>${STYLE}${HEADER}<main><h1>Products</h1><table>
		<tr><th>Product</th><th>Stock</th><th>Price</th></tr>
		<tr><td>Canvas bag</td><td>120</td><td>€ 24.00</td></tr><tr><td>Tea tin</td><td>38</td><td>€ 9.50</td></tr>
		<tr><td>Wool socks</td><td>0</td><td>€ 14.00</td></tr></table></main>`,
	"/sign-in": `<title>Sign in</title>${STYLE}${HEADER}<form><h1>Sign in</h1><label>E-mail<input value="ana@northwind.example"></label>
		<label>Code from your phone<input></label><button type="button">Sign in</button></form>`,
};

/** A session on the demo shop, which its browser reaches at `shop`. */
async function shopping(t: TestContext, turns: (shop: string) => readonly string[]): Promise<Stage> {
	const at = await stage(t, "browser", { viewport: WIDE });
	const pages = await site(PAGES);
	t.after(async () => pages[Symbol.asyncDispose]());
	const shop = pages.url.replace("127.0.0.1", "shop.localhost");
	const { session, open } = await homeWith(at, "Storefront", turns(shop));
	const id = await session("Order page");

	t.after(() => {
		for (const name of [`pi-${id}`, `pi-${id}-2`]) {
			spawnSync("agent-browser", ["--session", name, "close"], { stdio: "ignore" });
		}
	});

	await open(id);

	return at;
}

/** Waits for the page in the pane, and gives the pane half of the window. */
async function shown({ browser }: Stage): Promise<void> {
	await browser.wait(`document.querySelector("[data-browser-pane] img")?.naturalWidth > 0`);
	const { x, y, height } = await browser.box(SPLITTER);
	await browser.drag(SPLITTER, x - 210, y + height / 2);
	await browser.evaluate("new Promise((done) => setTimeout(done, 1500))");
}

it("the live pane with its steps, and a dialog", async (t) => {
	const at = await shopping(t, (shop) => [
		script(
			`const b = ${TOOLS};`,
			`await b.open({ url: "${shop}/products" });`,
			`await b.open({ url: "${shop}/orders" });`,
			"await b.snapshot({});",
			`return await b.hover({ target: "#refund-1041" });`,
		),
		"Order 1041 is the only one with a refund asked. Its button is there and enabled.",
		script(`return await ${TOOLS}.click({ target: "#refund-1041" });`),
		"The shop asks before it refunds. Should I go on?",
	]);

	const { say, shot, reads } = at;
	await say("Is there an open refund on the orders page?", "there and enabled");
	await shown(at);
	await shot("pane");
	await say("Refund it.", "Should I go on?");
	await reads("Refund order 1041?");
	await shot("dialog");
});

it("an agent asks for a person, who takes over and hands back", async (t) => {
	const reason = "Sign in to Northwind with the code from your phone, then hand back. I go on with the export.";

	const at = await shopping(t, (shop) => [
		script(
			`await ${TOOLS}.open({ url: "${shop}/sign-in" });`,
			`return await ${TOOLS}.handoff({ reason: ${JSON.stringify(reason)} });`,
		),
		"The shop wants a code from your phone. I asked you to sign in.",
		"Thanks, I am in. The export is running.",
	]);

	const { browser, say, shot, press, type } = at;
	await say("Export last month's orders.", "I asked you to sign in.");
	await browser.wait(`document.querySelector("[data-browser-asks]")`);
	await shown(at);
	await shot("needs-you");
	await press("[data-browser-asks] button");
	await type("[data-browser-pane] input[maxlength]", "Signed in, the session lasts an hour");
	await shot("control");
});

it("a subagent with a browser of its own", async (t) => {
	// The model answers a subagent with the same turn: only the main agent can spawn.
	const at = await shopping(t, (shop) => [
		script(
			`const main = "pi__subagents__tools__spawn" in tools;`,
			`await ${TOOLS}.open({ url: "${shop}/" + (main ? "orders" : "products") });`,
			`if (main) await tools.pi__subagents__tools__spawn({ name: "Stock", task: "Look up what is out of stock.", wait: true });`,
		),
		"The wool socks are out of stock. No open order has them.",
	]);

	const { browser, say, shot } = at;
	await say("Does any open order wait for a product we ran out of?", "out of stock.");
	await browser.wait(`document.querySelector("[data-pane-conversation]")`);
	await shown(at);
	await shot("subagent");
});
