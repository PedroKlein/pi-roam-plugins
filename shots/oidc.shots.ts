import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type PersonId,
	type PiRoamPrincipal,
	SIGN_IN_STORAGE,
	sleep,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SignInFlow, SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { Browser, targetPath, type Viewport, within } from "@earendil-works/pi-roam/v1/testing";
import { OidcSettings } from "../plugins/oidc/contract.ts";
import { rememberGroups } from "../plugins/oidc/src/access.ts";
import { Kept } from "../plugins/oidc/src/kept.ts";
import { bench, share } from "../plugins/oidc/test/bench.ts";
import { providerOf, type Roam, roamWith } from "../plugins/oidc/test/roam.ts";
import { pluginFolder } from "./stage.ts";

const GROUPS = {
	"platform-team": { name: "Platform", role: "admin", people: 4 },
	"payments-team": { name: "Payments", role: "editor", people: 9 },
	"design-guild": { name: "Design", role: "participant", people: 6 },
	"internal-audit": { name: "Audit", role: "viewer", people: 2 },
	"support-l2": { name: "Support", people: 10 },
} as const;

const PARTNERS = {
	reviewers: { name: "Partner reviewers", role: "viewer", people: 5 },
	builders: { name: "Partner builders", people: 3 },
} as const;

const listed = (groups: Record<string, { readonly name: string; readonly role?: string }>): unknown =>
	Object.fromEntries(Object.entries(groups).map(([claim, { name, role }]) => [claim, { name, role }]));

const PROVIDERS = {
	staff: { title: "Example staff", issuer: "https://login.example.com", clientId: "roam", groups: listed(GROUPS) },
	partners: { title: "Partners", issuer: "https://id.partner.example", clientId: "roam", groups: listed(PARTNERS) },
	contractors: {
		title: "Contractors",
		issuer: "https://sso.contractors.example",
		clientId: "roam",
		clientSecret: "$CONTRACTORS_SECRET",
		groups: { all: { name: "Contractors" } },
	},
};

interface Page {
	readonly browser: Browser;
	/** Opens the server as a browser that isn't signed in, which leads to the sign-in page. */
	readonly visit: (origin: string) => Promise<void>;
	readonly shot: (name: string) => Promise<void>;
	readonly press: (label: string) => Promise<void>;
	readonly reads: (text: string) => Promise<void>;
}

async function pageOf(t: TestContext, { width, height, phone }: Viewport): Promise<Page> {
	const browser = await Browser.start();
	t.after(async () => browser.close());
	await browser.size({ width, height, phone });

	await browser.call("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: phone });

	// Kept until the end: Roam marks a plugin as changed as soon as a file in its folder does.
	const taken = new Map<string, Buffer>();

	t.after(async () => {
		const folder = join(pluginFolder("oidc"), "images");
		await mkdir(folder, { recursive: true });
		await Promise.all([...taken].map(async ([name, image]) => writeFile(join(folder, `${name}.webp`), image)));
	});

	const found = (label: string): string =>
		`[...document.querySelectorAll("button, a, [role=button]")].find((e) => e.checkVisibility() && e.innerText.includes(${JSON.stringify(label)}))`;

	return {
		browser,
		visit: async (origin) => {
			await browser.open(`${origin}/_pi-roam/signed-in`);
			await browser.evaluate(`void setTimeout(() => location.assign("/"))`);
		},
		shot: async (name) => {
			await sleep(1200, context);
			const shot = await browser.call("Page.captureScreenshot", { format: "webp", quality: 90 });
			taken.set(name, Buffer.from((shot as { readonly data: string }).data, "base64"));
		},
		press: async (label) => {
			await browser.wait(`document.readyState === "complete" && ${found(label)}`);
			await browser.evaluate(`${found(label)}.click()`);
		},
		reads: async (text) => browser.wait(`document.body.innerText.includes(${JSON.stringify(text)})`),
	};
}

/** Signs `count` made-up people in to each group, as the providers would. */
async function peopled(
	roam: Roam,
	way: string,
	groups: Record<string, { readonly name: string; readonly people: number }>,
) {
	await roam.asServer(async (ctx) => {
		const flow = await ctx.get(SignInFlow, {});

		for (const { name: group, people } of Object.values(groups)) {
			for (let nth = 0; nth < people; nth += 1) {
				const name = `${group} ${String(nth + 1)}`;

				const done = await flow.complete(
					{ provider: way, subject: name, name, makes: "person", groups: [group], label: "", kind: "browser" },
					ctx,
				);

				if (nth === 0 && done.kind === "signed-in") {
					await rememberGroups(done.person, way, ctx);
				}
			}
		}

		await (await ctx.get(Kept, {})).see({ way, answers: true }, ctx);
	});
}

async function openAsOwner(roam: Roam, { browser }: Page, path: string): Promise<void> {
	const { person } = roam.owner as PiRoamPrincipal & { readonly person: PersonId };

	const { token } = await roam.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ person, name: "Ana", provider: "owner", subject: "owner", label: "", kind: "browser" },
			ctx,
		),
	);

	await browser.open(`${roam.origin}/_pi-roam/signed-in`);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${roam.origin}${path}`);
}

void it("signing in", async (t) => {
	const roam = await roamWith(t, {
		providers: { ...PROVIDERS, contractors: { ...PROVIDERS.contractors, clientSecret: undefined } },
	});

	const page = await pageOf(t, { width: 720, height: 460, phone: false });
	await page.visit(roam.origin);
	await page.reads("Choose where your account is");
	await page.shot("sign-in");

	await page.browser.evaluate(
		`localStorage.setItem("pedroklein.oidc.last", JSON.stringify({ way: "oidc-staff", until: 1 }))`,
	);

	await page.browser.reload();
	await page.reads("yours has ended");
	await page.shot("sign-in-again");
});

void it("someone in no group", async (t) => {
	const staff = await providerOf(t, { eve: { name: "Eve Martin", groups: ["book-club"] } });

	const roam = await roamWith(t, {
		providers: { staff: { ...PROVIDERS.staff, issuer: staff.issuer }, partners: PROVIDERS.partners },
	});

	const page = await pageOf(t, { width: 720, height: 560, phone: false });
	await page.visit(roam.origin);
	await page.press("Example staff");
	await page.press("Eve Martin");
	await page.reads("Ask for one of these");
	await page.shot("refused");
});

void it("settings", async (t) => {
	const roam = await roamWith(t, { onlyOwnersUseThisDevice: true, providers: PROVIDERS });
	await sleep(2500, context);
	await peopled(roam, "oidc-staff", GROUPS);
	await peopled(roam, "oidc-partners", PARTNERS);

	const [thing] = await roam.as(roam.owner, async (ctx) => {
		const { list } = await ctx.get(ThingsList, { workspace: roam.pi, kind: OidcSettings.name, from: "" });
		const { rows } = await until(list, (now) => now.rows.length > 0, within("the settings", ctx));

		return rows.flatMap((row) => idOf(OidcSettings, row) ?? []);
	});

	if (thing === undefined) {
		throw new Error("OIDC sign-in has no settings");
	}

	const page = await pageOf(t, { width: 1200, height: 860, phone: false });
	const at = targetPath([roam.pi], { kind: "thing", workspace: roam.pi, thing }, { kind: "settings" });
	await openAsOwner(roam, page, at);
	await page.reads("Nobody can sign in");
	await page.reads("31 people");
	await page.shot("settings");
	await page.press("Example staff");
	await page.reads("Admin at Global");
	await page.reads("platform-team, 4 people");
	await page.shot("provider");
	await openAsOwner(roam, page, at);
	await page.press("Contractors");
	await page.reads("CONTRACTORS_SECRET");
	await page.shot("problems");

	await openAsOwner(
		roam,
		page,
		targetPath([roam.pi], { kind: "workspace", workspace: roam.pi }, { kind: "settings" }),
	);

	await page.press("Create link");
	await page.reads("People join by signing in");
	await page.shot("no-invites");
});

void it("a session that loses This device", async (t) => {
	const { roam, ben, project, session, agentWrites } = await bench(t, true);
	const own = await session(roam.owner, "Fix the checkout form");
	const workspace = own as string as WorkspaceId;

	await roam.as(roam.owner, async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace }), "share")?.setPrivate({ private: true }, ctx);
	});

	await agentWrites(own, roam.owner);
	const page = await pageOf(t, { width: 1000, height: 640, phone: false });
	const at = [roam.pi, project, workspace];
	await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }));
	await page.reads("That is all.");
	await page.browser.evaluate(`document.querySelector("[aria-label*='Invite people']").click()`);
	await page.reads("Agents lose This device for good");
	await page.shot("device-at-risk");
	await share(roam, workspace, { kind: "person", person: ben.person }, "participant");
	await openAsOwner(roam, page, targetPath(at, { kind: "workspace", workspace }));
	await page.reads("Agents here can't use This device");
	await page.shot("device-lost");
});
