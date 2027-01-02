// A session with a bench for Deploys, and results as its runs would have left them.
import {
	BACKGROUND_CONTEXT as context,
	epochNow,
	type PersonId,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ids, type TestServer, testModelProvider } from "@earendil-works/pi-roam/v1/testing";
import { type BenchId, BenchKind, type Runs, type What } from "../contract.ts";
import type { RoamResult, TryResult } from "../src/results.ts";
import { Store } from "../src/store.ts";

export const TRIED: TryResult = {
	shots: [],
	problems: [{ kind: "refused", label: "Approve", text: "Not allowed", at: "src/board.tsx:9" }],
};

export const ROAM: RoamResult = {
	now: "1.12.0",
	next: "1.13.0",
	plugins: [
		{
			name: "shop.deploys",
			title: "Deploys",
			state: "needs",
			step: "update",
			text: "board: the saved state doesn't fit\n    at deploys.waitsFor",
		},
		{
			name: "shop.invoices",
			title: "Invoices",
			state: "needs",
			step: "types",
			text: "src/list.tsx(14,9): error TS2554: Expected 2 arguments, but got 3.",
		},
		{ name: "shop.sign-in", title: "Shop sign-in", state: "untried", text: "It needs a sign-in provider to start." },
		...["Customers", "Delivery", "Opening hours", "Orders", "Prices", "Reviews", "Stock", "Suppliers"].map(
			(title) => ({
				name: `shop.${title.toLowerCase()}`,
				title,
				state: "works" as const,
			}),
		),
	],
};

interface MadeOptions {
	readonly server: TestServer;
	readonly home: WorkspaceId;
	readonly by: Parameters<typeof testModelProvider>[1]["by"];
	readonly folder: string;
	readonly answers: readonly string[];
}

export async function sessionWithBench({ server, home, by, folder, answers }: MadeOptions): Promise<{
	readonly session: SessionId;
	readonly bench: BenchId;
}> {
	const provider = await testModelProvider(server, { workspace: home, by, script: answers }, context);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	const person = { kind: "person", person: by.person } as const;

	const session = await server.host.root(async (ctx) => {
		const things = await ctx.get(Things, {});
		const defaults = { model, location: null, shared: true, opensWith: null };
		const at = { workspace: home, by: person };
		await makeThing(things, SessionDefaultsKind, { ...at, name: "Defaults", input: { defaults } }, ctx);

		return sessionOf(
			(
				await makeWorkspace(
					things,
					SessionWorkspace,
					{ ...at, name: "Deploys: show who waits", input: { model } },
					ctx,
				)
			).workspace,
		);
	}, context);

	return { session, bench: await benchIn(server, session, by.person, folder) };
}

export const benchIn = async (
	server: TestServer,
	session: SessionId,
	person: PersonId,
	folder: string,
): Promise<BenchId> =>
	server.host.root(async (ctx) => {
		const at = { workspace: session, name: "Workbench", input: { folder }, by: { kind: "person", person } } as const;

		return (await makeThing(await ctx.get(Things, {}), BenchKind, at, ctx)).thing;
	}, context);

export const keep = async <W extends What>(
	server: TestServer,
	bench: BenchId,
	what: W,
	result: NonNullable<Runs[W]>["result"],
): Promise<void> =>
	server.host.root(async (ctx) => {
		const at = epochNow();
		await (await ctx.get(Store, {})).keep({ bench, what, at, result: { [what]: { at, result } }, pictures: [] }, ctx);
	}, context);
