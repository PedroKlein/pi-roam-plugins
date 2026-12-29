// Who gets in: through a provider of the file and a group of it, and no other way.
import assert from "node:assert/strict";
import { it, type TestContext } from "node:test";
import { Workspace, withTicks } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import type { FakeProvider } from "./provider.ts";
import { eventually, providerOf, type Roam, roamWith } from "./roam.ts";

const groups = { "platform-team": { name: "Platform" } };

const settingsOf = (providers: Record<string, FakeProvider>, more = {}): unknown => ({
	providers: Object.fromEntries(
		Object.entries(providers).map(([key, { issuer }]) => [key, { title: key, issuer, clientId: "roam", groups }]),
	),
	...more,
});

const ana = { name: "Ana Souza", groups: ["platform-team", "book-club"] };
const eve = { name: "Eve Martin", groups: ["book-club"] };

async function one(t: TestContext, more = {}): Promise<{ readonly staff: FakeProvider; readonly roam: Roam }> {
	const staff = await providerOf(t, { ana: { ...ana }, eve: { ...eve } });

	return { staff, roam: await roamWith(t, settingsOf({ staff }, more)) };
}

it("signs in who is in a group of the file, and refuses who isn't", async (t) => {
	const { staff, roam } = await one(t);
	const signedIn = await roam.signIn("staff", "ana");
	assert.equal(signedIn.status, 200);
	assert.ok(await roam.isSignedIn(signedIn.token));

	const refused = await roam.signIn("staff", "eve");
	assert.equal(refused.status, 403);
	assert.match(refused.problem ?? "", /Eve Martin/);
	assert.deepEqual(refused.groups, ["Platform"]);
	await assert.rejects(roam.personOf(staff, "staff", "eve"), "nobody was made for them");
});

it("reads groups at userinfo when the ID token has none", async (t) => {
	const { staff, roam } = await one(t);
	staff.groupsAtUserinfo = true;
	assert.equal((await roam.signIn("staff", "ana")).status, 200);
	assert.equal((await roam.signIn("staff", "eve")).status, 403);
});

it("names the groups that may enter when a provider sends none, as some do for people in no group", async (t) => {
	const { staff, roam } = await one(t);
	staff.accounts.set("ana", { name: "Ana Souza" });
	const refused = await roam.signIn("staff", "ana");
	assert.equal(refused.status, 403);
	assert.match(refused.problem ?? "", /named no group/);
	assert.deepEqual(refused.groups, ["Platform"]);
});

it("keeps people of two providers apart", async (t) => {
	const [staff, partners] = [
		await providerOf(t, { ana }),
		await providerOf(t, { ana: { ...ana, name: "Other Ana" } }, "s3cret"),
	];

	process.env["OIDC_TEST_SECRET"] = "s3cret";

	const roam = await roamWith(t, {
		providers: {
			staff: { title: "Staff", issuer: staff.issuer, clientId: "roam", groups },
			partners: {
				title: "Partners",
				issuer: partners.issuer,
				clientId: "roam",
				clientSecret: "$OIDC_TEST_SECRET",
				groups: { "platform-team": { name: "Partners: Platform" } },
			},
		},
	});

	assert.equal((await roam.signIn("staff", "ana")).status, 200);
	assert.equal((await roam.signIn("partners", "ana")).status, 200);

	const [first, second] = [
		await roam.personOf(staff, "staff", "ana"),
		await roam.personOf(partners, "partners", "ana"),
	];

	assert.notEqual(first.person, second.person);

	const answer = await roam.answerOf("staff", "ana");
	const mixed = await roam.post("/_pi-roam/sign-in/oidc-partners/finish", { search: answer });
	assert.equal(mixed.status, 403, "an answer of one provider doesn't count at another");
});

it("refuses answers that are made up, sent twice or badly signed", async (t) => {
	const { staff, roam } = await one(t);

	const finish = async (search: string): Promise<number> =>
		(await roam.post("/_pi-roam/sign-in/oidc-staff/finish", { search })).status;

	const real = await roam.answerOf("staff", "ana");
	assert.equal(await finish(real), 200);
	assert.equal(await finish(real), 403, "sent twice");
	assert.equal(await finish("?state=x&code=y"), 403, "a made-up state");
	const state = new URLSearchParams(await roam.answerOf("staff", "ana")).get("state") ?? "";
	assert.equal(await finish(`?state=${state}&code=y`), 403, "a made-up code");

	for (const forge of ["nonce", "audience", "expired", "key"] as const) {
		staff.forge = forge;
		assert.equal((await roam.signIn("staff", "ana")).status, 403, forge);
	}
});

it("closes every other way in, except the owner's link on the server itself", async (t) => {
	const { roam } = await one(t);

	const invite = await roam.as(roam.owner, async (ctx) =>
		withTicks(await ctx.get(Workspace, { workspace: roam.pi }), "share")?.invite(
			{ role: "admin", uses: "unlimited" },
			ctx,
		),
	);

	const token = new URL(invite?.url ?? "", roam.origin).hash.slice(1);

	for (const path of [
		"/_pi-roam/invite/",
		"/_p4/invite/",
		"/_pi-roam/%69nvite/",
		"/%5fp4/invite/",
		"/_pi-roam/sign-in/link/",
		"/_p4/sign-in/%6cink/",
	]) {
		assert.equal((await roam.post(path, { token, name: "Outsider" })).status, 404, path);
	}

	assert.equal((await fetch(`${roam.origin}/_pi-roam/sign-in/owner/`)).status, 200);
	assert.equal((await fetch(`${roam.origin}/_pi-roam/sign-in/oidc/`)).status, 200);
});

it("changes nothing without a file, and ends the sign-ins of providers that are gone", async (t) => {
	const { staff, roam } = await one(t);
	const { token } = await roam.signIn("staff", "ana");
	const partners = await providerOf(t, { ana });
	await roam.configure(settingsOf({ partners }));

	await eventually(async () => {
		assert.equal(await roam.isSignedIn(token), false);
	});

	await eventually(async () => {
		assert.equal((await roam.signIn("partners", "ana")).status, 200);
	});

	assert.equal((await roam.post("/_pi-roam/sign-in/oidc-staff/start", {})).status, 404);
	const later = await roam.signIn("partners", "ana");
	await roam.configure(undefined);

	await eventually(async () => {
		assert.equal(await roam.isSignedIn(later.token), false);
	});

	assert.equal((await fetch(`${roam.origin}/_pi-roam/invite/`)).status, 200);
	assert.notEqual(staff.issuer, partners.issuer);
});

it("keeps what the file said when it can't be read, and stays shut", async (t) => {
	const { roam } = await one(t);
	const { token } = await roam.signIn("staff", "ana");
	await roam.configure("{ not json");
	await new Promise((done) => setTimeout(done, 1500));
	assert.equal(await roam.isSignedIn(token), true);
	assert.equal((await roam.signIn("staff", "ana")).status, 200);
	assert.equal((await fetch(`${roam.origin}/_pi-roam/invite/`)).status, 404);

	const broken = await roamWith(t, "{ not json");
	assert.equal((await fetch(`${broken.origin}/_pi-roam/invite/`)).status, 404);
	assert.equal((await fetch(`${broken.origin}/_pi-roam/sign-in/owner/`)).status, 200);
});

it("ends sign-ins at their age, also the ones of other ways", async (t) => {
	const { roam } = await one(t, { signInHours: 4 / 3600 });

	const other = await roam.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ person: roam.owner.person, name: "Owner", provider: "link", subject: "x", label: "", kind: "browser" },
			ctx,
		),
	);

	const { token } = await roam.signIn("staff", "ana");
	assert.ok(await roam.isSignedIn(token));

	await eventually(async () => {
		assert.equal(await roam.isSignedIn(token), false);
	});

	assert.equal(await roam.isSignedIn(other.token), false);
});

it("signs out who left every group", async (t) => {
	const { staff, roam } = await one(t);
	const { token } = await roam.signIn("staff", "ana");
	staff.accounts.set("ana", { ...ana, groups: [] });
	assert.equal((await roam.signIn("staff", "ana")).status, 403);
	assert.equal(await roam.isSignedIn(token), false);
});

it("lets only the person who set the server up add an account", async (t) => {
	const { staff, roam } = await one(t);
	const { token: anas } = await roam.signIn("staff", "ana");

	const start = async (token?: string): Promise<number> =>
		(await roam.post("/_pi-roam/sign-in/oidc-staff/start", { link: true }, token)).status;

	assert.equal(await start(), 403);
	assert.equal(await start(anas), 403);
	staff.accounts.set("pat", { name: "Pat Lee", groups: ["platform-team"] });

	const owners = await roam.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ person: roam.owner.person, name: "Owner", provider: "owner", subject: "owner", label: "", kind: "browser" },
			ctx,
		),
	);

	assert.equal(
		(await roam.signIn("staff", "ana", { link: true, token: owners.token })).status,
		403,
		"Ana is someone else",
	);

	assert.equal((await roam.signIn("staff", "pat", { link: true, token: owners.token })).linked, true);
	assert.equal((await roam.personOf(staff, "staff", "pat")).person, roam.owner.person);
	assert.equal((await roam.signIn("staff", "pat")).status, 200);
});

it("leaves the other providers working when one is set up badly", async (t) => {
	const staff = await providerOf(t, { ana });
	const [{ issuer }, clientId] = [staff, "roam"];

	const roam = await roamWith(t, {
		providers: {
			staff: { title: "Staff", issuer, clientId, groups },
			secret: {
				title: "No secret",
				issuer,
				clientId,
				clientSecret: "$OIDC_TEST_MISSING",
				groups: { a: { name: "A" } },
			},
			same: { title: "Same name", issuer, clientId, groups },
			"Bad key": { title: "Bad key", issuer, clientId, groups: { b: { name: "B" } } },
		},
	});

	assert.equal((await roam.signIn("staff", "ana")).status, 200);

	for (const key of ["secret", "same", "Bad%20key"]) {
		assert.notEqual((await roam.post(`/_pi-roam/sign-in/oidc-${key}/start`, {})).status, 200, key);
	}
});
