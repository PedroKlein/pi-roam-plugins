// A Pi with the plugin: a session's agent with a scripted model, the Pi's owner, and an internet of their own.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	idOf,
	PI_WORKSPACE,
	type PiRoamPrincipal,
	Request,
	RequestInbox,
	type SessionId,
	sessionOf,
	ThingsList,
	until,
	type WithTicks,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { FileVaultKind } from "@earendil-works/pi-roam/v1/secrets";
import { OneThing } from "@earendil-works/pi-roam/v1/server";
import {
	builtInPlugin,
	owner,
	type PagePerson,
	TEST_MODEL_PROVIDER,
	type TestHarness,
	type TestServer,
	testHarness,
	testServer,
	within,
} from "@earendil-works/pi-roam/v1/testing";
import { fauxAssistantMessage, fauxText, fauxToolCall } from "@earendil-works/pi-roam/v1/worker";
import { type Settings, type Source, Sources, WebKind } from "../contract.ts";
import { type Internet, internet } from "./internet.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

type OwnersCtx = Ctx<PiRoamPrincipal>;
type OwnersWeb = WithTicks<typeof WebKind.contract, ["keep"]>;

export interface World {
	readonly t: TestServer;
	readonly owner: PagePerson;
	readonly net: Internet;
	readonly session: SessionId;
	/** Works as the Pi's owner. */
	readonly asOwner: <T>(work: (ctx: OwnersCtx) => Promise<T>) => Promise<T>;
	/** Works with the Web of the whole Pi as its owner does on its page. */
	readonly web: <T>(work: (web: OwnersWeb, ctx: OwnersCtx) => Promise<T>) => Promise<T>;
	/** Uses these providers, SearXNG being the test's own. */
	readonly use: (...providers: Settings["providers"][number]["use"][]) => Promise<void>;
	/** What the agent's call of a tool answers. */
	readonly call: (tool: string, args: object) => Promise<unknown>;
	/** What the plugin tells the agent at its next request. */
	readonly prompt: () => Promise<string | undefined>;
	readonly sources: () => Promise<readonly Source[]>;
	/** Changes the session's sources as the owner does in the pane. */
	readonly change: (work: (sources: PersonsSources, ctx: OwnersCtx) => Promise<unknown>) => Promise<void>;
	/** The one question waiting for the owner. */
	readonly asked: () => Promise<Question>;
	readonly questions: () => Promise<number>;
	readonly close: () => Promise<void>;
}

type PersonsSources = Awaited<ReturnType<typeof sourcesOf>>;

interface Question {
	readonly input: Readonly<Record<string, unknown>>;
	readonly answer: (choice: string) => Promise<unknown>;
}

const sourcesOf = async (session: SessionId, ctx: OwnersCtx) => ctx.get(Sources, { session });

/** The Web of the whole Pi, which the plugin makes. */
async function webId(ctx: OwnersCtx) {
	const { list } = await ctx.get(ThingsList, { workspace: PI_WORKSPACE, kind: WebKind.name, from: "" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, within("the Web", ctx))).rows;
	const thing = row === undefined ? undefined : idOf(WebKind, row);
	assert.ok(thing);

	return thing;
}

export async function world({ plugins = [] }: { readonly plugins?: readonly string[] } = {}): Promise<World> {
	const net = await internet();
	const t = await testServer({ plugins: [ROOT, ...plugins, TEST_MODEL_PROVIDER] }, context);

	// A key can be saved once Pi's own vault is there.
	await t.host.root(async (ctx) => {
		const vault = (await ctx.get(OneThing, { kind: FileVaultKind.name })).thing;
		await until(vault, (id) => id !== "", within("the file vault", ctx));
	}, context);

	const h: TestHarness = await testHarness(t, { plugins: [ROOT, ...plugins, builtInPlugin("environments")] }, context);

	const me = await owner(t, context);
	const session = sessionOf(h.workspace);

	const asOwner: World["asOwner"] = async (work) => (await t.client(me, context)).root(work, context);

	const web: World["web"] = async (work) =>
		asOwner(async (ctx) => {
			const held = withTicks(
				await ctx.get(WebKind.contract, { workspace: PI_WORKSPACE, thing: await webId(ctx) }),
				"keep",
			);

			assert.ok(held);

			return work(held, ctx);
		});

	await h.held(await asOwner(webId), () => true, context);

	const inbox = async <T>(work: (rows: readonly { readonly request: never }[], ctx: OwnersCtx) => Promise<T>) =>
		asOwner(async (ctx) => {
			const { rows } = await (await ctx.get(RequestInbox, {})).actionablePage({ limit: 10 }, ctx);

			return work(rows as never, ctx);
		});

	return {
		t,
		owner: me,
		net,
		session,
		asOwner,
		web,
		use: async (...providers) => {
			await web(async (held, ctx) => {
				for (const { use } of held.settings.value.providers) {
					await held.removeProvider({ provider: use }, ctx);
				}

				for (const provider of providers) {
					await held.addProvider({ provider }, ctx);

					if (provider === "searxng") {
						const searxng = held.settings.value.providers.find(({ use }) => use === "searxng");
						assert.ok(searxng?.use === "searxng");
						await held.setProvider({ provider: { ...searxng, address: net.url } }, ctx);
					} else {
						await held.setKey({ provider, key: `${provider}-key` }, ctx);
					}
				}

				await held.setReading({ reading: { offerBrowser: true, privateAddresses: true } }, ctx);
			});
		},
		call: async (tool, args) => {
			const code = `return await tools.pedroklein__web__web__${tool}(${JSON.stringify(args)});`;

			h.respond([
				fauxAssistantMessage([fauxToolCall("codemode", { code })], { stopReason: "toolUse" }),
				fauxAssistantMessage([fauxText("ok")]),
			]);

			assert.equal((await h.ask("Work.", context)).status, "done");
			const [result] = h.results().slice(-1);

			if (result === undefined || result.isError) {
				throw new Error(result?.text ?? "no result");
			}

			return JSON.parse(result.text.slice(result.text.indexOf("Output:") + 7)) as unknown;
		},
		prompt: async () => {
			h.respond([fauxAssistantMessage([fauxText("ok")])]);
			assert.equal((await h.ask("Hi.", context)).status, "done");
			assert.deepEqual(h.errors, []);
			const text = h.sections().get("pedroklein-web");

			return text === "" ? undefined : text;
		},
		sources: async () => asOwner(async (ctx) => (await sourcesOf(session, ctx)).sources.value),
		change: async (work) => {
			await asOwner(async (ctx) => work(await sourcesOf(session, ctx), ctx));
		},
		asked: async () => {
			await eventually(async () => (await inbox(async (rows) => Promise.resolve(rows.length))) === 1);

			return inbox(async ([row], ctx) => {
				assert.ok(row);
				const { request } = row;
				const view = await (await ctx.get(Request, { request })).read?.({}, ctx);

				return {
					input: view?.input as Question["input"],
					answer: async (choice: string) =>
						asOwner(async (as) => (await as.get(Request, { request })).answer?.({ answer: { choice } }, as)),
				};
			});
		},
		questions: async () => inbox(async (rows) => Promise.resolve(rows.length)),
		close: async () => {
			await h.close(context);
			await t.close(context);
			await net.close();
		},
	};
}

/** Waits, up to 10 seconds, until `holds`. */
export async function eventually(holds: () => Promise<boolean>): Promise<void> {
	for (let tries = 0; tries < 100; tries += 1) {
		if (await holds()) {
			return;
		}

		await new Promise((resolve) => setTimeout(resolve, 100));
	}

	assert.fail(`never held: ${holds.toString()}`);
}
