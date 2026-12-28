// A project with an Editor from a provider, and sessions with an agent that works on This device.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import {
	BACKGROUND_CONTEXT as context,
	idOf,
	type KindName,
	type Party,
	type SessionId,
	sleep,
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
import { type Person, providerOf, type Roam, roamWith } from "./roam.ts";

type Role = "viewer" | "participant" | "editor" | "admin";

const DONE = "That is all.";

export const settings = (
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

export async function share(roam: Roam, workspace: WorkspaceId, party: Party, role: Role): Promise<void> {
	await roam.asServer(async (ctx) => {
		await withTicks(await ctx.get(Workspace, { workspace }), "share")?.setRole({ party, role }, ctx);
	});
}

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
export async function bench(t: TestContext, onlyOwners: boolean): Promise<Bench> {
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
