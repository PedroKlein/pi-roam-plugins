import { it, type TestContext } from "node:test";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type Reference,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { targetPath, within } from "@earendil-works/pi-roam/v1/testing";
import { type Draft, LEAST, Making, Rules } from "../plugins/routines/contract.ts";
import { homeWith, modelIn, PHONE, type Stage, script, stage } from "./stage.ts";

const VIEW = { width: 1360, height: 860, phone: false } as const;
const WEEK = ["mon", "tue", "wed", "thu", "fri"] as const;

type Result = "done" | "failed" | "nothing";

const ends = (result: Result, note: string, report?: string): string =>
	script(`await tools.pedroklein__routines__rules__finish(${JSON.stringify({ result, note, report })}); return "ok";`);

const NOTES = "Seen up to 24 Dec: express 6.0.0, pino 10.1.0. The registry is slow before 08:00 UTC.";

interface Given {
	readonly draft: Omit<Partial<Draft>, "place"> & Pick<Draft, "name" | "prompt">;
	readonly runs?: readonly (readonly [Result, string, string?])[];
	readonly on?: boolean;
}

const CHECK: Given = {
	draft: {
		name: "Release check",
		starts: [{ kind: "weekly", days: [...WEEK], at: "08:30" }],
		prompt:
			"See if one of our main dependencies has a new major version. Read its changelog and say what it breaks here.",
		check: { command: "npm outdated --parseable", changed: true },
		level: "commands",
		tools: ["web__search", "web__fetch"],
		bans: ["git push", "npm publish"],
		memory: true,
		tells: { to: { kind: "inbox" }, when: "news" },
		needs: "It asks npm for the newest versions.",
	},
	runs: [
		["nothing", "Nothing new since Thursday"],
		["done", "Express 6 is out: two routes here need a change"],
		["failed", "npm didn't answer"],
		["nothing", "Nothing new"],
	],
	on: true,
};

const SHOP: readonly Given[] = [
	CHECK,
	{
		draft: {
			name: "Sort new issues",
			starts: [{ kind: "every", minutes: 60 }],
			prompt: "Label the new issues and say which one is urgent.",
		},
		runs: [["done", "Labelled 3, one is urgent: checkout fails for guests"]],
		on: true,
	},
	{
		draft: {
			name: "Weekly digest",
			starts: [{ kind: "weekly", days: ["fri"], at: "16:00" }],
			prompt: "Write what was merged this week, for people who don't read code.",
		},
	},
	{
		draft: {
			name: "Explain failures",
			starts: [{ kind: "session", is: "failed" }],
			prompt: "Read the session that failed and say in two lines why, and what to do about it.",
		},
		runs: [["done", "The model's quota ran out; send the message again after 14:00"]],
		on: true,
	},
];

const PAPERS: readonly Given[] = [
	{
		draft: {
			name: "Reading list",
			starts: [{ kind: "monthly", day: 1, at: "09:00" }],
			prompt: "Find papers that cite the ones in refs.bib and are newer than the last run.",
			memory: true,
		},
		runs: [["done", "Four papers, one contradicts section 3"]],
		on: true,
	},
	{
		draft: {
			name: "Check the references",
			starts: [{ kind: "weekly", days: ["sun"], at: "20:00" }],
			prompt: "Open every link in refs.bib and list the dead ones.",
		},
		runs: [
			["failed", "refs.bib isn't there"],
			["failed", "refs.bib isn't there"],
			["failed", "refs.bib isn't there"],
		],
		on: true,
	},
];

/** The first thing of `kind` in `workspace`, with what `tick` gives. */
async function first<K extends typeof Rules | typeof SessionDefaultsKind>(
	kind: K,
	workspace: WorkspaceId,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Reference<K["contract"]>> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: kind.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within(kind.name, ctx))).rows;

	return ctx.get(kind.contract as K["contract"], { workspace, thing: row?.thing } as never);
}

const rulesOf = async (routine: WorkspaceId, ctx: Ctx<PiRoamPrincipal>) =>
	must(withTicks(await first(Rules, routine, ctx), "edit"));

function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error("Ana can't do this");
	}

	return value;
}

/** Makes the routine in `place` as Ana and has its runs happen; `runs` has the newest first. */
async function routineIn({ page }: Stage, place: WorkspaceId, { draft, runs = [], on = false }: Given) {
	const by = { kind: "person", person: page.as.person } as const;
	const whole: Draft = { ...LEAST, place, starts: [], zone: "UTC", rounds: 1, ...draft };
	const client = await page.server.client(page.as, context);

	const made = await client.root(
		async (ctx) => (await ctx.get(Making, {})).save({ how: "keep", draft: whole }, ctx),
		context,
	);

	if (runs.length > 0) {
		await page.server.host.root(async (ctx) => {
			const defaults = { model: null, location: null, shared: true, opensWith: null };
			const at = { workspace: made, name: "Session defaults", input: { defaults }, by };
			await makeThing(await ctx.get(Things, {}), SessionDefaultsKind, at, ctx);
		}, context);
	}

	if (on) {
		await client.root(async (ctx) => (await rulesOf(made, ctx)).turn({ on: true }, ctx), context);
	}

	for (const [index, [result, note, report]] of [...runs].reverse().entries()) {
		const model = await modelIn(page, made, [ends(result, note, report), "Done."]);

		await client.root(async (ctx) => {
			const defaults = withTicks(await first(SessionDefaultsKind, made, ctx), "edit");
			await must(defaults).setFields({ model }, ctx);
			const rules = await rulesOf(made, ctx);
			await rules.runNow({}, ctx);
			await until(rules.runs, (all) => all.length > index && all.every(({ endedAt }) => endedAt > 0), ctx);
		}, context);
	}

	return made;
}

const place = async (at: Stage, name: string, answers: readonly string[] = ["Done."]) => homeWith(at, name, answers);

const openRoutine = async ({ page, pi }: Stage, home: WorkspaceId, made: WorkspaceId): Promise<void> =>
	page.open(targetPath([pi, home, made], { kind: "workspace", workspace: made }));

it("every routine", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const shop = await place(at, "Webshop");
	const papers = await place(at, "Thesis");

	await Promise.all([
		...SHOP.map(async (each) => routineIn(at, shop.home, each)),
		...PAPERS.map(async (each) => routineIn(at, papers.home, each)),
	]);

	await shop.open(await shop.session("Checkout"));
	await at.choose("Routines");
	await at.reads("Release check", "[data-routines-page]");
	await at.reads("Paused itself", "[data-routines-page]");
	await at.shot("routines");
	await at.size(PHONE);
	await at.shot("phone");
});

it("one routine", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const { home } = await place(at, "Webshop");
	const made = await routineIn(at, home, CHECK);
	const client = await at.page.server.client(at.page.as, context);
	await client.root(async (ctx) => (await rulesOf(made, ctx)).remember({ notes: NOTES }, ctx), context);
	await openRoutine(at, home, made);
	await at.reads("Express 6", "[data-routine-page]");
	await at.shot("routine");
});

it("one that paused itself", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const { home } = await place(at, "Thesis");
	const made = await routineIn(at, home, must(PAPERS[1]));
	await openRoutine(at, home, made);
	await at.reads("in a row", "[data-routine-banner]");
	await at.shot("paused");
});

it("a draft", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const asked = { ...CHECK.draft, tells: { to: "inbox", when: "news" } };

	const shop = await place(at, "Webshop", [
		script(`await tools.pedroklein__routines__desk__draft(${JSON.stringify(asked)}); return "ok";`),
		"Here is the routine. Turn it on when it looks right.",
	]);

	const session = await shop.session("Check releases");
	await shop.open(session);
	await at.say("Every workday morning, check if a dependency has a new major version.", "Here is the routine");
	await at.reads("It asks for", "[data-routine-draft]");
	await at.shot("draft");
});

it("a wake-up", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });

	const shop = await place(at, "Webshop", [
		script(
			`await tools.pedroklein__routines__wake_up__later({ minutes: 10, text: "See if the build passed" }); return "ok";`,
		),
		"The build takes about ten minutes. I'll look again then.",
	]);

	await shop.open(await shop.session("Fix the build"));
	await at.say("Push it, and check the build in ten minutes.", "about ten minutes");
	await at.reads("See if the build passed", "[data-wake-line]");
	await at.shot("wake-up");
});

it("templates", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const shop = await place(at, "Webshop");
	await shop.open(await shop.session("Checkout"));
	await at.choose("Routines");
	await at.choose("Templates");
	await at.reads("New major versions", "[data-routines-page]");
	await at.shot("templates");
	await at.press("[data-routine-template='Review my pull requests'] button");
	await at.type("[data-routine-blank=repo]", "acme/webshop");
	await at.reads("Pull requests of acme/webshop", "[role=dialog]");
	await at.shot("fill-in");
});

it("a result", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const { home } = await place(at, "Webshop");

	const made = await routineIn(at, home, {
		draft: {
			name: "Review my pull requests",
			prompt: "Say what to look at first in the pull requests of {{repo}} that wait for me.",
			blanks: [{ key: "repo", label: "Repository", value: "acme/webshop", choices: [], ask: false }],
			tells: { to: { kind: "inbox" }, when: "news" },
		},
		runs: [
			[
				"done",
				"Two wait for you, start with #41",
				[
					"- **#41 Drop the old price column.** The export in `export/prices.ts` still reads it, so it would fail tonight.",
					"- **#43 Rename a button.** Nothing to worry about.",
				].join("\n"),
			],
		],
	});

	await openRoutine(at, home, made);

	const inbox = `[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.ariaLabel ?? ""))`;
	const row = `[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Two wait for you"))`;
	await at.browser.wait(inbox);
	await at.browser.evaluate(`${inbox}.click()`);
	await at.browser.wait(row);
	await at.browser.evaluate(`${row}.click()`);
	await at.reads("Drop the old price column", "[data-routine-result]");
	await at.shot("result");
});

const PLAN = [
	"1. Keep the filter in the address of the page, in `orders/list.tsx`.",
	"2. Read it from there when the page opens.",
	"3. One test: open an order, go back, and the filter is still set.",
].join("\n");

it("steps", async (t: TestContext) => {
	const at = await stage(t, "routines", { viewport: VIEW });
	const { home } = await place(at, "Webshop", [ends("done", "Keep the order filter in the address", PLAN), "Done."]);

	const made = await routineIn(at, home, {
		draft: {
			name: "Build an issue",
			prompt: "",
			starts: [{ kind: "github", repo: "acme/webshop", is: "issue", label: "build" }],
			steps: [
				{ kind: "agent", name: "Plan", prompt: "Read the issue and write a short plan.", level: "read" },
				{ kind: "approval", name: "Is the plan right?", back: "Plan" },
				{ kind: "command", name: "Tests", command: "npm test", back: "Plan" },
			],
			level: "commands",
		},
	});

	await openRoutine(at, home, made);
	await at.choose("Edit");
	await at.reads("Sending back goes to", "[role=dialog]");
	await at.browser.evaluate(`document.querySelector("[role=dialog] [data-routine-step]").scrollIntoView()`);
	await at.shot("steps");
	await openRoutine(at, home, made);
	await at.choose("Run now");
	await at.reads("Waits for an answer", "[data-routine-page]");
	const inbox = `[...document.querySelectorAll("a, button")].find((e) => /^inbox/i.test(e.ariaLabel ?? ""))`;
	const row = `[...document.querySelectorAll("a, button")].find((e) => e.textContent.includes("Build an issue: Is"))`;
	await at.browser.wait(inbox);
	await at.browser.evaluate(`${inbox}.click()`);
	await at.browser.wait(row);
	await at.browser.evaluate(`${row}.click()`);
	await at.reads("Keep the filter", "[data-routine-approve]");
	await at.shot("approve");
});
