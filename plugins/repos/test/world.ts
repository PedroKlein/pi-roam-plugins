// A Pi with the plugin on the shop's machine: a session's agent with a scripted model, and the Pi's owner.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
	admin,
	BACKGROUND_CONTEXT as context,
	type Party,
	sessionOf,
	type WithTicks,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { type MachineId, ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { makeThing, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	ids,
	owner,
	type PagePerson,
	person,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { Box } from "../../../testing/box/contract.ts";
import { boxPlugin } from "../../../testing/box/plugin.ts";
import { type Note, type Read, type Reader, type ReadsId, ReadsKind } from "../contract.ts";
import { reposPlugin } from "../plugin.ts";
import { type Shop, shopMachine } from "./shop.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const BOX = fileURLToPath(new URL("../../../testing/box/", import.meta.url));

type Client = Awaited<ReturnType<TestServer["client"]>>;
type OwnersContext = Parameters<Parameters<Client["root"]>[0]>[0];
type OwnersReads = WithTicks<typeof ReadsKind.contract, ["files"]>;

export interface World {
	readonly machine: Shop;
	readonly sessionIn: (folder: string) => Promise<void>;
	/** A session on another machine, which the server can't read. */
	readonly sessionInBox: (folder: string) => Promise<void>;
	/** Works with the thing as the Pi's owner does on its page. */
	readonly asOwner: <T>(work: (reads: OwnersReads, ctx: OwnersContext) => Promise<T>) => Promise<T>;
	/** Works with it as an Admin of the session from whom, like from its agents, the owner took This device. */
	readonly asGuest: World["asOwner"];
	/** What a script of the agent answers. */
	readonly script: (code: string) => Promise<unknown>;
	readonly call: (tool: string, args: object) => Promise<unknown>;
	/** What the plugin tells the agent at its next request. */
	readonly prompt: () => Promise<string | undefined>;
	readonly readers: () => Promise<readonly Reader[]>;
	/** What Roam itself keeps. */
	readonly stored: () => Promise<{ readonly reads: readonly Read[]; readonly notes: readonly Note[] }>;
	readonly close: () => Promise<void>;
}

export async function world(): Promise<World> {
	const machine: Shop = await shopMachine();
	const t = await testServer({ plugins: [ROOT, BOX, TEST_MODEL_PROVIDER], bases: "installed" }, context);
	let session: { readonly h: TestHarness; readonly thing: ReadsId } | undefined;

	const now = () => {
		assert.ok(session);

		return session;
	};

	const sessionOn = async (on: MachineId, folder: string): Promise<void> => {
		const h = await testHarness(
			t,
			{ plugins: [ROOT, BOX, builtInPlugin("environments")], location: { machine: on, folder: ids.folder(folder) } },
			context,
		);

		const { workspace } = h;

		const thing = await t.host.root(async (ctx) => {
			const by = { kind: "plugin", plugin: reposPlugin.name } as const;
			const place = { workspace, name: "Repos", input: {}, by };

			return (await makeThing(await ctx.get(Things, {}), ReadsKind, place, ctx)).thing;
		}, context);

		await h.held(thing, () => true, context);
		session = { h, thing };
	};

	const sessionIn: World["sessionIn"] = async (folder) => {
		const device = await t.host.root(
			async (ctx) => (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value as MachineId,
			context,
		);

		await sessionOn(device, folder);
	};

	const sessionInBox: World["sessionInBox"] = async (folder) => {
		const box = await t.host.root(async (ctx) => {
			const things = await ctx.get(Things, {});
			const by = { kind: "plugin", plugin: boxPlugin.name } as const;
			const place = { workspace: await things.pi({}, ctx), name: "Box", input: {}, by };

			return (await makeThing(things, Box, place, ctx)).thing;
		}, context);

		await sessionOn(box, folder);
	};

	const as = async <T>(who: PagePerson, work: (reads: OwnersReads, ctx: OwnersContext) => Promise<T>): Promise<T> => {
		const { h, thing } = now();
		const client = await t.client(who, context);

		return client.root(async (ctx) => {
			const reads = withTicks(await ctx.get(ReadsKind.contract, { workspace: h.workspace, thing }), "files");
			assert.ok(reads);

			return work(reads, ctx);
		}, context);
	};

	const asOwner: World["asOwner"] = async (work) => as(await owner(t, context), work);

	const asGuest: World["asGuest"] = async (work) => {
		const { workspace } = now().h;
		const guest = await person(t, { name: "Ana", in: [workspace], role: admin }, context);

		const parties: readonly Party[] = [
			{ kind: "person", person: guest.person },
			{ kind: "agent", session: sessionOf(workspace) },
		];

		await t.host.root(async (ctx) => {
			const thing = (await ctx.get(OneThing, { kind: ThisDevice.name })).thing.value;
			const pi = await (await ctx.get(Things, {})).pi({}, ctx);
			const share = withTicks(await ctx.get(Workspace, { workspace: pi }), "share");

			for (const party of parties) {
				await share?.setRole({ party, role: "none", thing }, ctx);
			}
		}, context);

		return as(guest, work);
	};

	const script = async (code: string): Promise<unknown> => {
		const { h } = now();

		h.respond([
			fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
			fauxAssistantMessage([fauxText("ok")]),
		]);

		assert.equal((await h.ask("Work.", context)).status, "done");
		const [result] = h.results().slice(-1);

		if (result === undefined || result.isError) {
			throw new Error(result?.text ?? "no result");
		}

		return JSON.parse(result.text.slice(result.text.indexOf("Output:") + 7));
	};

	return {
		machine,
		sessionIn,
		sessionInBox,
		asOwner,
		asGuest,
		script,
		call: async (tool: string, args: object): Promise<unknown> =>
			script(`return await tools.pedroklein__repos__reads__${tool}(${JSON.stringify(args)});`),
		prompt: async (): Promise<string | undefined> => {
			const { h } = now();
			h.respond([fauxAssistantMessage([fauxText("ok")])]);
			assert.equal((await h.ask("Hi.", context)).status, "done");
			assert.deepEqual(h.errors, []);
			const text = h.sections().get("pedroklein-repos");

			return text === "" ? undefined : text;
		},
		readers: async (): Promise<readonly Reader[]> => asOwner(async (reads, ctx) => reads.check({}, ctx)),
		stored: async (): Promise<{ readonly reads: readonly Read[]; readonly notes: readonly Note[] }> =>
			asOwner(async ({ reads, notes }) => Promise.resolve({ reads: reads.value, notes: notes.value })),
		close: async (): Promise<void> => {
			await session?.h.close(context);
			await t.close(context);
			await machine.close();
		},
	};
}
