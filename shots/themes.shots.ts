import { mkdir, rename, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { folderNamed, homeWith, stage, WINDOW } from "./stage.ts";

const ANSWER = `The orders page asked for each customer on its own. It asks once now.

- **Before:** 41 queries, 900 ms
- **After:** 2 queries, 60 ms

\`\`\`ts
// One query for all customers of the page.
const customers = await db.customers.byIds(orders.map((order) => order.customer));
return orders.map((order) => ({ ...order, customer: customers.get(order.customer) }));
\`\`\`

The test in \`orders.test.ts\` counts the queries, so it can't come back unseen.`;

// Colours of the themes of the same names, as the themes CLI writes them.
const THEMES = {
	"tokyo-night": {
		appearance: "dark",
		ansi: "#32344A #F7768E #9ECE6A #E0AF68 #7AA2F7 #AD8EE6 #449DAB #787C99 #444B6A #FF7A93 #B9F27C #FF9E64 #7DA6FF #BB9AF7 #0DB9D7 #ACB0D0",
		semantic: {
			bg: "#1A1B26",
			fg: "#A9B1D6",
			muted: "#565F89",
			accent: "#7AA2F7",
			error: "#F7768E",
			warning: "#E0AF68",
			ok: "#9ECE6A",
			info: "#7DCFFF",
			border: "#3B4261",
			bg_alt: "#16161E",
			syntax: {
				keyword: "#BB9AF7",
				string: "#9ECE6A",
				number: "#FF9E64",
				comment: "#565F89",
				type: "#2AC3DE",
				function: "#7AA2F7",
			},
		},
	},
	everforest: {
		appearance: "dark",
		ansi: "#475258 #E67E80 #A7C080 #DBBC7F #7FBBB3 #D699B6 #83C092 #D3C6AA #475258 #E67E80 #A7C080 #DBBC7F #7FBBB3 #D699B6 #83C092 #D3C6AA",
		semantic: {
			bg: "#2D353B",
			fg: "#D3C6AA",
			muted: "#859289",
			accent: "#7FBBB3",
			error: "#E67E80",
			warning: "#DBBC7F",
			ok: "#A7C080",
			info: "#7FBBB3",
			border: "#3D484D",
			bg_alt: "#232A2E",
			syntax: {
				keyword: "#E69875",
				string: "#A7C080",
				number: "#D699B6",
				comment: "#859289",
				type: "#83C092",
				function: "#DBBC7F",
			},
		},
	},
	"rose-pine-dawn": {
		appearance: "light",
		ansi: "#F2E9E1 #B4637A #286983 #EA9D34 #56949F #907AA9 #D7827E #575279 #9893A5 #B4637A #286983 #EA9D34 #56949F #907AA9 #D7827E #575279",
		semantic: {
			bg: "#FAF4ED",
			fg: "#575279",
			muted: "#797593",
			accent: "#907AA9",
			error: "#B4637A",
			warning: "#EA9D34",
			ok: "#286983",
			info: "#56949F",
			border: "#CECACD",
			bg_alt: "#FFFAF3",
			syntax: {
				keyword: "#907AA9",
				string: "#EA9D34",
				number: "#D7827E",
				comment: "#9893A5",
				type: "#56949F",
				function: "#286983",
			},
		},
	},
	"catppuccin-latte": {
		appearance: "light",
		ansi: "#5C5F77 #D20F39 #40A02B #DF8E1D #1E66F5 #EA76CB #179299 #ACB0BE #6C6F85 #D20F39 #40A02B #DF8E1D #1E66F5 #EA76CB #179299 #BCC0CC",
		semantic: {
			bg: "#EFF1F5",
			fg: "#4C4F69",
			muted: "#8C8FA1",
			accent: "#8839EF",
			error: "#D20F39",
			warning: "#DF8E1D",
			ok: "#40A02B",
			info: "#1E66F5",
			border: "#BCC0CC",
			bg_alt: "#E6E9EF",
			syntax: {
				keyword: "#8839EF",
				string: "#40A02B",
				number: "#FE640B",
				comment: "#8C8FA1",
				type: "#DF8E1D",
				function: "#1E66F5",
			},
		},
	},
} as const;

it("one session in four themes", async (t) => {
	const state = await folderNamed(t, "themes-state");
	const before = process.env["XDG_STATE_HOME"];
	process.env["XDG_STATE_HOME"] = state;

	t.after(() => {
		if (before === undefined) {
			delete process.env["XDG_STATE_HOME"];
		} else {
			process.env["XDG_STATE_HOME"] = before;
		}
	});

	await mkdir(join(state, "themes"));

	// As `themes set` does it: a new link renamed over the last one.
	const set = async (name: string): Promise<void> => {
		await symlink(join(state, name), join(state, "themes", "next"));
		await rename(join(state, "themes", "next"), join(state, "themes", "current"));
	};

	for (const [name, { appearance, ansi, semantic }] of Object.entries(THEMES)) {
		await mkdir(join(state, name));

		await writeFile(
			join(state, name, "theme.json"),
			JSON.stringify({ appearance, palette: { ansi: ansi.split(" "), semantic } }),
		);
	}

	await set("tokyo-night");
	const at = await stage(t, "themes", { viewport: { ...WINDOW, width: 1000, height: 680 } });
	const { session, open } = await homeWith(at, "Storefront", [ANSWER]);
	await open(await session("Slow orders page"));
	await at.say("Why is the orders page slow?", "come back unseen.");

	for (const [name, { appearance, semantic }] of Object.entries(THEMES)) {
		await set(name);
		await at.browser.colorScheme(appearance);

		await at.browser.wait(
			`getComputedStyle(document.documentElement).getPropertyValue("--semantic-color-background-canvas") === "${semantic.bg}"`,
		);

		await at.shot(name);
	}
});
