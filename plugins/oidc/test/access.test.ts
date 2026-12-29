// What people and their agents may do once they are in: roles from groups, and who gets to This device.
import assert from "node:assert/strict";
import { it } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type GroupId,
	PickerList,
	type SessionId,
	ShareList,
	sleep,
	type ThingId,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import { within } from "@earendil-works/pi-roam/v1/testing";
import { AgentsDevice } from "../contract.ts";
import { settleAgents } from "../src/access.ts";
import { bench, settings, share } from "./bench.ts";
import { eventually, type Person, providerOf, type Roam, roamWith } from "./roam.ts";

/** Every group with a role at Global, by name. */
async function rolesOf(roam: Roam): Promise<Record<string, string>> {
	return roam.asServer(async (ctx) => {
		const { list } = await ctx.get(ShareList, { workspace: roam.pi, thing: "" as ThingId });
		const { rows } = await until(list, (now) => now.rows.length > 0, within("roles", ctx));

		return Object.fromEntries(
			rows.filter(({ party }) => party.kind === "group").map(({ name, role }) => [name, role]),
		);
	});
}

/** What someone gets of Global: `admin` may share it, `present` only sees it. */
async function reachOf(roam: Roam, who: Person): Promise<"admin" | "none" | "present"> {
	return roam.as(who, async (ctx) => {
		const pi = await ctx.get(Workspace, { workspace: roam.pi });

		if (withTicks(pi, "share") !== undefined) {
			return "admin";
		}

		return (await until(pi.info, () => true, ctx)).present ? "present" : "none";
	});
}

it("gives groups their role from the file, and takes it back", async (t) => {
	const staff = await providerOf(t, {
		ana: { name: "Ana", groups: ["platform", "support"] },
		ben: { name: "Ben", groups: ["support"] },
	});

	const roam = await roamWith(t, settings(staff, { platform: "admin", support: "viewer" }));
	await roam.signIn("staff", "ana");
	await roam.signIn("staff", "ben");
	assert.deepEqual(await rolesOf(roam), { Platform: "admin", Support: "viewer" });
	const [ana, ben] = [await roam.personOf(staff, "staff", "ana"), await roam.personOf(staff, "staff", "ben")];
	assert.equal(await reachOf(roam, ana), "admin", "the highest role of two groups");
	assert.equal(await reachOf(roam, ben), "present");

	staff.accounts.set("ana", { name: "Ana", groups: ["support"] });
	await roam.signIn("staff", "ana");
	assert.equal(await reachOf(roam, ana), "present", "a role goes with its group");

	await roam.configure(settings(staff, { platform: "admin", support: undefined }));

	await eventually(async () => {
		assert.deepEqual(await rolesOf(roam), { Platform: "admin" });
	});

	await roam.configure(settings(staff, { platform: "editor", support: "participant" }));

	await eventually(async () => {
		assert.deepEqual(await rolesOf(roam), { Platform: "editor", Support: "participant" });
	});
});

it("puts back a role of the file that was changed in Share, and leaves the ones it doesn't name", async (t) => {
	const staff = await providerOf(t, { ana: { name: "Ana", groups: ["platform", "support"] } });
	const roam = await roamWith(t, settings(staff, { platform: "editor" }));
	await roam.signIn("staff", "ana");

	const groupOf = async (wanted: string): Promise<GroupId> =>
		roam.as(roam.owner, async (ctx) => {
			const { list } = await ctx.get(PickerList, { workspace: roam.pi, purpose: "people" });

			const { rows } = await until(
				list,
				(now) => now.rows.some(({ name }) => name === wanted),
				within("groups", ctx),
			);

			const party = rows.find(({ name }) => name === wanted)?.party;

			return party?.kind === "group" ? party.group : assert.fail();
		});

	await share(roam, roam.pi, { kind: "group", group: await groupOf("Platform") }, "viewer");
	await share(roam, roam.pi, { kind: "group", group: await groupOf("Support") }, "participant");
	assert.deepEqual(await rolesOf(roam), { Platform: "viewer", Support: "participant" });
	await roam.signIn("staff", "ana");
	assert.deepEqual(await rolesOf(roam), { Platform: "editor", Support: "participant" });
});

it("keeps members and their agents off This device, and owners' own sessions on it", async (t) => {
	const { roam, ben, session, deviceFor, agentWrites } = await bench(t, true);
	await assert.rejects(session(ben, "Ben's"), /not available/);
	const open = await session(roam.owner, "Open to the project");
	assert.equal(await deviceFor(open, ben), "none");
	assert.equal(await agentWrites(open, ben), false);
	assert.equal(await deviceFor(open, "agents"), "none");

	const owners = await session(roam.owner, "Private");

	await roam.as(roam.owner, async (ctx) => {
		const workspace = await ctx.get(Workspace, { workspace: owners as string as WorkspaceId });
		await withTicks(workspace, "share")?.setPrivate({ private: true }, ctx);
	});

	assert.equal(await agentWrites(owners, roam.owner), true);
	assert.equal(await deviceFor(owners, "agents"), "use");

	const party = { kind: "person", person: ben.person } as const;
	await share(roam, owners as string as WorkspaceId, party, "viewer");
	await sleep(500, context);
	assert.equal(await deviceFor(owners, "agents"), "use", "someone who only watches changes nothing");
	await share(roam, owners as string as WorkspaceId, party, "participant");

	await eventually(async () => {
		assert.equal(await deviceFor(owners, "agents"), "none");
	}, 5000);

	assert.equal(await agentWrites(owners, ben), false, "shared after its agent started");
});

it("lets an Admin at Global use This device, until they aren't one anymore", async (t) => {
	const { staff, roam, session, deviceFor, agentWrites } = await bench(t, true);
	await roam.signIn("staff", "ana");
	const ana = await roam.personOf(staff, "staff", "ana");
	const anas = await session(ana, "Ana's");

	await roam.asServer(async (ctx) => {
		const workspace = await ctx.get(Workspace, { workspace: anas as string as WorkspaceId });
		await withTicks(workspace, "share")?.setPrivate({ private: true }, ctx);
	});

	assert.equal(await deviceFor(anas, ana), "use");
	assert.equal(await agentWrites(anas, ana), true);
	staff.accounts.set("ana", { name: "Ana", groups: ["support"] });
	await roam.signIn("staff", "ana");
	assert.equal(await deviceFor(anas, ana), "none");

	await eventually(async () => {
		assert.equal(await deviceFor(anas, "agents"), "none");
	}, 5000);
});

it("gives This device back to people when the option is off, and starts by leaving it alone", async (t) => {
	const { staff, roam, ben, session, deviceFor, agentWrites } = await bench(t, false);
	const bens = await session(ben, "Ben's");
	assert.equal(await deviceFor(bens, ben), "use");
	assert.equal(await agentWrites(bens, ben), true);
	await roam.configure(settings(staff, { platform: "admin" }, true));

	await eventually(async () => {
		assert.equal(await deviceFor(bens, ben), "none");
	});

	await eventually(async () => {
		assert.equal(await deviceFor(bens, "agents"), "none");
	}, 5000);

	await roam.configure(settings(staff, { platform: "admin" }, false));

	await eventually(async () => {
		assert.equal(await deviceFor(bens, ben), "use");
	});
});

it("tells who is in a session that its agents lost This device, not when it was hidden there", async (t) => {
	const { roam, ben, session } = await bench(t, true);

	const lostIn = async (one: SessionId, who: Person): Promise<boolean> =>
		roam.as(who, async (ctx) => {
			const held = await ctx.get(AgentsDevice, { workspace: one as string as WorkspaceId });

			return until(held.lost, () => true, within("whether it is lost", ctx));
		});

	const shared = await session(roam.owner, "Open to the project");
	await roam.asServer(async (ctx) => settleAgents(shared, ctx));

	await eventually(async () => {
		assert.equal(await lostIn(shared, ben), true);
	});

	const hidden = await session(roam.owner, "Private");
	const workspace = hidden as string as WorkspaceId;

	await roam.as(roam.owner, async (ctx) => {
		const at = await ctx.get(Workspace, { workspace });

		const { value: thing } = await roam.asServer(
			async (server) => (await server.get(OneThing, { kind: ThisDevice.name })).thing,
		);

		await withTicks(at, "share")?.setPrivate({ private: true }, ctx);
		await withTicks(at, "hide")?.hideThing({ thing, shown: false }, ctx);
	});

	await sleep(500, context);
	assert.equal(await lostIn(hidden, roam.owner), false);
	await assert.rejects(lostIn(hidden, ben));
});
