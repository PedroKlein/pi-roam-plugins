// What people and their agents may do once they are in: roles from groups, and who gets to This device.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it, type TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	type GroupId,
	idOf,
	type KindName,
	type Party,
	PickerList,
	type SessionId,
	ShareList,
	sleep,
	type ThingId,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeWorkspace, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { machineAccess, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { AgentConversation, AgentKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { callAnswer, ids, testModelProvider, within } from "@earendil-works/pi-roam/v1/testing";
import type { FakeProvider } from "./provider.ts";
import { eventually, type Person, providerOf, type Roam, roamWith } from "./roam.ts";

type Role = "viewer" | "participant" | "editor" | "admin";

const DONE = "That is all.";

const settings = (
	staff: FakeProvider,
	roles: Record<string, Role | undefined>,
	onlyOwnersUseThisDevice = false,
): unknown => ({
	onlyOwnersUseThisDevice,
	providers: {
		staff: {
			title: "Staff",
			issuer: staff.issuer,
			clientId: "roam",
			groups: {
				platform: { name: "Platform", role: roles["platform"] },
				support: { name: "Support", role: roles["support"] },
			},
		},
	},
});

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

async function share(roam: Roam, workspace: WorkspaceId, party: Party, role: Role): Promise<void> {
	await roam.asServer(async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace }), "share")?.setRole({ party, role }, ctx);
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

interface Bench {
	readonly staff: FakeProvider;
	readonly roam: Roam;
	readonly ben: Person;
	readonly project: WorkspaceId;
	readonly session: (by: Person, name: string) => Promise<SessionId>;
	/** What `who` gets of This device in a session. */
	readonly deviceFor: (session: SessionId, who: Person | "agents") => Promise<string>;
	/** Asks the session's agent to write a file in its folder; whether it did. */
	readonly agentWrites: (session: SessionId, by: Person) => Promise<boolean>;
}

/** Ben is an Editor of a project, Ana an Admin at Global by her group. */
async function bench(t: TestContext, onlyOwners: boolean): Promise<Bench> {
	const staff = await providerOf(t, {
		ana: { name: "Ana", groups: ["platform"] },
		ben: { name: "Ben", groups: ["support"] },
	});

	const roam = await roamWith(t, settings(staff, { platform: "admin" }, onlyOwners));
	await roam.signIn("staff", "ben");
	const ben = await roam.personOf(staff, "staff", "ben");
	const folder = await mkdtemp(join(tmpdir(), "oidc-work-"));
	t.after(async () => rm(folder, { recursive: true, force: true }));
	const by = { kind: "person", person: roam.owner.person } as const;

	const project = await roam.as(roam.owner, async (ctx) => {
		const make = withTicks(await ctx.get(Workspace, { workspace: roam.pi }), "make");

		const made = await make?.makeWorkspace(
			{ kind: "pi.coding.project" as KindName, name: "Webshop", input: { folder } },
			ctx,
		);

		return made?.workspace ?? assert.fail();
	});

	await share(roam, project, { kind: "person", person: ben.person }, "editor");

	const device = await roam.asServer(async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value);

	const file = join(folder, "written");
	const script = Array.from({ length: 12 }, () => [callAnswer("bash", { command: `touch ${file}` }), DONE]).flat();
	const provider = await testModelProvider(roam.server, { workspace: project, by: roam.owner, script }, context);

	return {
		staff,
		roam,
		ben,
		project,
		session: async (maker, name) =>
			roam.asServer(async (ctx) => {
				const input = {
					model: { provider, model: ids.model("faux-1"), thinking: "off" as const },
					location: { kind: "folder" as const, location: { machine: device as string as MachineId, folder } },
				};

				const made = await makeWorkspace(
					await ctx.get(Things, {}),
					SessionWorkspace,
					{
						workspace: project,
						name,
						input,
						by: maker === roam.owner ? by : { kind: "person", person: maker.person },
					},
					ctx,
				);

				return made.workspace as string as SessionId;
			}),
		deviceFor: async (session, who) =>
			roam.asServer(async (ctx) => {
				const caller = who === "agents" ? ({ kind: "agent", session } as const) : who;
				const workspace = session as string as WorkspaceId;

				return machineAccess(
					caller,
					await machineAnswer(await ctx.get(Things, {}), workspace, device, caller, ctx),
				);
			}),
		agentWrites: async (session, asker) => {
			await rm(file, { force: true });
			await run(roam, asker, session);

			return existsSync(file);
		},
	};
}

/** Sends a message and waits for the end of the agent's answer. */
async function run(roam: Roam, who: Person, session: SessionId): Promise<void> {
	await roam.as(who, async (ctx) => {
		const workspace = session as string as WorkspaceId;
		const { list } = await ctx.get(ThingsList, { workspace, kind: AgentKind.name, from: "" });
		const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the agent", ctx))).rows;
		const thing = (row && idOf(AgentKind, row)) ?? assert.fail();
		const { main } = await ctx.get(AgentKind.contract, { workspace, thing });
		const conversation = (await until(main, (now) => now !== null, within("the conversation", ctx))) ?? assert.fail();
		const feed = await ctx.get(AgentConversation, { session, conversation });
		const read = withTicks(feed, "read") ?? assert.fail();

		const ends = async (): Promise<number> =>
			JSON.stringify((await read.entries({ limit: 100, order: "ascending" }, ctx)).items).split(DONE).length;

		const before = await ends();
		await withTicks(feed, "send")?.submit({ parts: ["go"], whenBusy: "steer", requestId: uuidv7() }, ctx);
		const waiting = within("the end of the run", ctx);

		while ((await ends()) === before) {
			await sleep(50, waiting);
		}
	});
}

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
