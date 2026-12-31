// These pictures show the real lazygit, which must be installed. The other programs are stand-ins.
import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	sessionOf,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { Workstream } from "../plugins/places/contract.ts";
import { type App, AppsKind } from "../plugins/terminal/contract.ts";
import { folderNamed, modelIn, PHONE, pluginFolder, type Stage, script, stage } from "./stage.ts";

const REPO = "github.com/northwind/storefront";
const ORDERS = "github.com/northwind/orders-api";
const INFRA = "github.com/northwind/infra";
const VIEW = { width: 1440, height: 900, phone: false };
const LIST = "[data-terminal-list]";
const OUT = "[data-terminal-window]";
const SIDE = "[data-terminal-side]";

const app = (id: string, name: string, command: string, more: Partial<App> = {}): App => ({
	id,
	name,
	command,
	shows: "window",
	tells: false,
	agents: false,
	...more,
});

const APPS: readonly App[] = [
	app("dev", "Dev server", "npm run dev", { shows: "beside" }),
	app("tests", "Tests", "npm test -- --watch", { shows: "beside" }),
	app("database", "Database", "psql shop_dev", { repo: ORDERS }),
	app("deploy", "Deploy to staging", "npm run deploy", { tells: true, agents: true, pattern: "error|failed" }),
];

const NPM = `#!/bin/bash
case "$*" in
"run dev")
	printf '\\n  \\e[32mVITE v7.1.2\\e[0m  ready in 412 ms\\n\\n'
	printf '  ➜  Local:   \\e[1mhttp://localhost:5173/\\e[0m\\n  ➜  Network: use --host to expose\\n\\n'
	printf '18:20:04 \\e[35m[vite]\\e[0m hmr update /src/session.ts\\n18:21:09 GET /account \\e[32m200\\e[0m 14 ms\\n'
	printf '18:21:12 POST /login \\e[31m500\\e[0m 31 ms\\n\\e[31mError: relation "sessions" does not exist\\e[0m\\n' ;;
"run deploy")
	printf '18:26:40 building image storefront:9c41e07\\n18:27:55 pushing layers 11 of 11\\n'
	[ -e /tmp/northwind/fails ] && { sleep 3; echo '18:29:03 error: column "expires_at" cannot be cast to timestamptz'; exit 1; } ;;
esac
exec sleep 300
`;

const BEFORE = `import { randomUUID } from "node:crypto";

const sessions = new Map();

export function login(user) {
  const id = randomUUID();
  sessions.set(id, { user: user.id });

  return id;
}

export function whoIs(id) {
  return sessions.get(id)?.user;
}
`;

const AFTER = `import { randomUUID } from "node:crypto";
import { store } from "./session-store.ts";

export async function login(user) {
  const id = randomUUID();
  await store.keep({ id, user: user.id, expiresAt: inDays(30) });

  return id;
}

export async function whoIs(id) {
  return (await store.find(id))?.user;
}
`;

const STAYS =
	"Sessions now live in Postgres, in a table with an expiry. The tests pass. Look at the changes before I commit.";

const WAITS = "Committed. The deploy takes a few minutes, so I'll pick this up when it ends.";

const FAILED =
	"The migration can't turn the old text column into a date by itself. Staging still runs the old version.";

const DEPLOY = script(`return await tools.pedroklein__terminal__apps__start({ name: "Deploy to staging" })`);

it("the window, the list to open from and the terminals beside the chat", async (t) => {
	const { at, session, open } = await shop(t, [STAYS]);
	const { press, reads, shot, browser, say } = at;
	await session("Stock on the list");
	await open(await session("Login sessions"));
	await say("Move the login sessions out of memory. A restart logs everyone out.", STAYS);

	await openApp(at, "Dev server");
	await reads("does not exist", SIDE);
	await selectError(at);
	await shot("beside");
	await browser.escape();

	await openApp(at, "lazygit");
	await reads("Local branches", OUT);
	await reads("session.ts", OUT);
	await shot("window");
	await press(`${OUT} [aria-label="Close"]`);

	await press("[data-terminal-open]");
	await reads("Running in this session", LIST);
	await shot("open");
	await press("[data-terminal-where]");
	await reads("Not on this machine", LIST);
	await shot("where");
	await browser.escape();
	await press("[data-terminal-edit]");
	await press('[data-app="Deploy to staging"]');
	await shot("apps");
});

it("the window on a phone", async (t) => {
	const { at, session, open } = await shop(t, [STAYS]);
	await open(await session("Login sessions"));
	await at.size(PHONE);
	await openApp(at, "lazygit");
	await at.reads("session.ts", OUT);
	await at.shot("phone");
});

it("what Pi waits for", async (t) => {
	const { at, session, open } = await shop(t, [DEPLOY, WAITS]);
	await open(await session("Login sessions"));
	await at.say("Commit it and deploy to staging.", WAITS);
	await at.reads("pushing layers");
	await at.shot("waiting");
});

it("a deploy that failed", async (t) => {
	const { at, session, open, folder } = await shop(t, [DEPLOY, WAITS, FAILED]);
	await writeFile(join(folder, "fails"), "");
	await open(await session("Login sessions"));
	await at.say("Commit it and deploy to staging.", WAITS);
	await at.reads(FAILED);
	await at.shot("ended", "[data-terminal-card]");
});

async function openApp({ press, browser }: Stage, name: string): Promise<void> {
	await press("[data-terminal-open]");
	await browser.wait(`document.querySelector('${LIST} input')`);
	await browser.type(`${LIST} input`, name);

	await browser.wait(
		`document.querySelector('${LIST} [aria-selected="true"]')?.innerText.includes(${JSON.stringify(name)})`,
	);

	await browser.enter();
}

async function selectError({ browser, press }: Stage): Promise<void> {
	await press(`${SIDE} [role="tab"]`);

	const box = await browser.evaluate<{ x: number; y: number; width: number }>(
		`(() => { const { x, y, width, height } = [...document.querySelectorAll('${SIDE} [data-terminal-screen] *')].find((e) => e.children.length === 0 && e.innerText?.trim() === 'Error: relation "sessions" does not exist').getBoundingClientRect(); return { x, y: y + height / 2, width }; })()`,
	);

	const mouse = async (type: string, x: number, buttons: number) =>
		browser.call("Input.dispatchMouseEvent", { type, x, y: box.y, button: "left", buttons, clickCount: 1 });

	await mouse("mousePressed", box.x + 1, 1);
	await mouse("mouseMoved", box.x + 100, 1);
	await mouse("mouseMoved", box.x + box.width - 1, 1);
	await mouse("mouseReleased", box.x + box.width - 1, 0);
}

interface Shop {
	readonly at: Stage;
	readonly folder: string;
	readonly session: (name: string) => Promise<SessionId>;
	readonly open: (session: SessionId) => Promise<void>;
}

/** A workstream with three repos, two of them on this machine, and the apps of its team. */
async function shop(t: TestContext, answers: readonly string[]): Promise<Shop> {
	const folder = await shopFolder(t);
	const at = await stage(t, "terminal", { more: [pluginFolder("places")], viewport: VIEW });
	const { page, pi } = at;
	const by = { kind: "person", person: page.as.person } as const;

	const { home, machine } = await page.server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const making = { workspace: pi, name: "Checkout", input: { repos: [REPO, ORDERS, INFRA] }, by };
		const { workspace } = await makeWorkspace(things, Workstream, making, ctx);
		const { thing } = await ctx.get(OneThing, { kind: ThisDevice.name });

		return { home: workspace, machine: thing.value as MachineId };
	}, context);

	await save(at, home);
	const model = await modelIn(page, home, answers);

	const location = {
		kind: "folder",
		location: { machine, folder: ids.folder(join(folder, "login-sessions")) },
	} as const;

	return {
		at,
		folder,
		session: async (name) =>
			page.server.host.root(async (ctx) => {
				const making = { workspace: home, name, input: { model, location }, by };

				return sessionOf((await makeWorkspace(await ctx.get(Things, {}), SessionWorkspace, making, ctx)).workspace);
			}, context),
		open: async (session) => page.open(targetPath([pi, home, session], { kind: "workspace", workspace: session })),
	};
}

async function save({ page }: Stage, home: WorkspaceId): Promise<void> {
	const by = { kind: "person", person: page.as.person } as const;

	const { thing } = await page.server.host.root(
		async (ctx) =>
			makeThing(await ctx.get(Things, {}), AppsKind, { workspace: home, name: "Apps", input: {}, by }, ctx),
		context,
	);

	await (await page.server.client(page.as, context)).root(async (ctx) => {
		const apps = withTicks(await ctx.get(AppsKind.contract, { workspace: home, thing }), "edit");

		for (const each of APPS) {
			await apps?.save({ app: each }, ctx);
		}
	}, context);
}

async function shopFolder(t: TestContext): Promise<string> {
	const folder = await folderNamed(t, "northwind");

	const [storefront, sessions, orders, bin] = ["storefront", "login-sessions", "orders-api", "bin"].map((each) =>
		join(folder, each),
	) as [string, string, string, string];

	const git = (cwd: string, ...args: readonly string[]) =>
		execFileSync(
			"git",
			["-c", "user.name=Ana", "-c", "user.email=ana@northwind.example", "-c", "commit.gpgsign=false", ...args],
			{ cwd },
		);

	for (const [at, identity] of [
		[storefront, REPO],
		[orders, ORDERS],
	] as const) {
		await mkdir(join(at, "src"), { recursive: true });
		await writeFile(join(at, "src/session.ts"), BEFORE);
		await writeFile(join(at, "src/server.ts"), "export const port = 3000;\n");
		git(at, "init", "-q", "-b", "main");
		git(at, "remote", "add", "origin", `https://${identity}.git`);
		git(at, "add", ".");
		git(at, "commit", "-qm", "feat: show stock on the list");
	}

	git(storefront, "branch", "checkout-redesign");
	git(storefront, "worktree", "add", "-q", "-b", "login-sessions", sessions);
	git(storefront, "worktree", "add", "-q", join(folder, "checkout-redesign"), "checkout-redesign");
	await writeFile(join(sessions, "src/session.ts"), AFTER);
	await writeFile(join(sessions, "src/session-store.ts"), "export const store = {};\n");
	await writeFile(join(folder, "checkout-redesign/src/server.ts"), "export const port = 3001;\n");

	const listed = [
		{ path: REPO, fullPath: storefront, worktree: storefront },
		{ path: ORDERS, fullPath: orders, worktree: orders },
	];

	await mkdir(bin);
	await writeFile(join(bin, "lazygit.yml"), "git:\n  autoFetch: false\n");
	const program = async (name: string, text: string) => writeFile(join(bin, name), text, { mode: 0o755 });
	await program("npm", NPM);
	await program("repos", `#!/bin/sh\necho '${JSON.stringify(listed)}'\n`);
	await Promise.all(["psql", "k9s", "nvim", "lazydocker"].map(async (name) => program(name, "#!/bin/sh\n")));

	await program(
		"shell",
		`#!/bin/sh\nexport PATH="${bin}:$PATH" LG_CONFIG_FILE="${bin}/lazygit.yml" PS1='\\W $ '\n[ "$1" = -lic ] && exec /bin/sh -c "$2"\nexec /bin/bash --norc --noprofile\n`,
	);

	const before = process.env["SHELL"];
	process.env["SHELL"] = join(bin, "shell");

	t.after(() => {
		process.env["SHELL"] = before;
	});

	return folder;
}
