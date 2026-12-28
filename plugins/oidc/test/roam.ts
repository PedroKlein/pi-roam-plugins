// A Pi Roam with the plugin and its settings file, and what a browser does to sign in there.
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import { SignInFlow, SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { owner, TEST_MODEL_PROVIDER, type TestServer, testServer } from "@earendil-works/pi-roam/v1/testing";
import { type Account, type FakeProvider, fakeProvider } from "./provider.ts";

const PLUGIN = fileURLToPath(new URL("..", import.meta.url));

export type Person = Awaited<ReturnType<typeof owner>>;

/** What a finished sign-in answers. */
export interface Answer {
	readonly status: number;
	readonly token?: string;
	readonly linked?: boolean;
	readonly problem?: string;
	readonly groups?: readonly string[];
}

export interface Roam {
	readonly server: TestServer;
	readonly origin: string;
	readonly pi: WorkspaceId;
	readonly owner: Person;
	/** Writes the settings file; `undefined` takes it away. */
	readonly configure: (settings: unknown) => Promise<void>;
	readonly post: (path: string, value: unknown, token?: string) => Promise<Answer & Record<string, unknown>>;
	/** The provider's answer to a started sign-in, as the browser brings it back. */
	readonly answerOf: (
		key: string,
		user: string,
		options?: { readonly link?: boolean; readonly token?: string },
	) => Promise<string>;
	readonly signIn: (
		key: string,
		user: string,
		options?: { readonly link?: boolean; readonly token?: string },
	) => Promise<Answer>;
	readonly asServer: <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => Promise<T>;
	readonly as: <T>(who: Person, run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => Promise<T>;
	readonly personOf: (provider: FakeProvider, key: string, user: string) => Promise<Person>;
	/** Whether a token still signs someone in. */
	readonly isSignedIn: (token: string | undefined) => Promise<boolean>;
}

/** A provider of this test, closed after it. */
export async function providerOf(
	t: TestContext,
	accounts: Record<string, Account>,
	secret?: string,
): Promise<FakeProvider> {
	const provider = await fakeProvider(accounts, secret);
	t.after(provider.close);

	return provider;
}

export async function roamWith(t: TestContext, settings: unknown): Promise<Roam> {
	const folder = await mkdtemp(join(tmpdir(), "oidc-"));
	const file = join(folder, "pedroklein.oidc.json");

	const configure = async (value: unknown): Promise<void> => {
		if (value === undefined) {
			await rm(file, { force: true });
		} else {
			await writeFile(file, typeof value === "string" ? value : JSON.stringify(value), { mode: 0o600 });
		}
	};

	await configure(settings);
	const server = await testServer({ plugins: [PLUGIN, TEST_MODEL_PROVIDER], admin: { folder } }, context);

	t.after(async () => {
		await server.close(context);
		await rm(folder, { recursive: true, force: true });
	});

	const origin = `http://127.0.0.1:${String(server.port)}`;
	const asServer: Roam["asServer"] = async (run) => server.host.root(run, context);

	const post: Roam["post"] = async (path, value, token) => {
		const answer = await fetch(`${origin}${path}`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				origin,
				...(token === undefined ? {} : { authorization: `Bearer ${token}` }),
			},
			body: JSON.stringify(value),
		});

		const text = await answer.text();
		const body = answer.headers.get("content-type")?.includes("json") === true ? (JSON.parse(text) as object) : {};

		return { ...body, status: answer.status };
	};

	const answerOf: Roam["answerOf"] = async (key, user, { link = false, token } = {}) => {
		const started = await post(`/_pi-roam/sign-in/oidc-${key}/start`, { link }, token);

		if (typeof started["url"] !== "string") {
			throw new Error(`no sign-in was started: ${JSON.stringify(started)}`);
		}

		const back = await fetch(`${started["url"]}&login=${user}`, { redirect: "manual" });

		return new URL(back.headers.get("location") ?? "").search;
	};

	return {
		server,
		origin,
		pi: await asServer(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx)),
		owner: await owner(server, context),
		configure,
		post,
		answerOf,
		signIn: async (key, user, options = {}) =>
			post(`/_pi-roam/sign-in/oidc-${key}/finish`, { search: await answerOf(key, user, options) }, options.token),
		asServer,
		as: async (who, run) => (await server.client(who, context)).root(run, context),
		personOf: async ({ issuer, accounts }, key, user) => {
			const person = await asServer(async (ctx) =>
				(await ctx.get(SignInFlow, {})).personOf({ provider: `oidc-${key}`, subject: `${issuer} ${user}` }, ctx),
			);

			assert.ok(person, `nobody is ${user}`);

			return { kind: "person", person, name: accounts.get(user)?.name ?? user };
		},
		isSignedIn: async (token = "") =>
			asServer(async (ctx) => (await (await ctx.get(SignIns, {})).verify(token, ctx)) !== null),
	};
}

/** Tries until `check` passes, for what the server does by itself. */
export async function eventually(check: () => Promise<void> | void, ms = 10_000): Promise<void> {
	const until = Date.now() + ms;

	for (;;) {
		try {
			await check();

			return;
		} catch (error) {
			if (Date.now() > until) {
				throw error;
			}

			await new Promise((done) => setTimeout(done, 50));
		}
	}
}
