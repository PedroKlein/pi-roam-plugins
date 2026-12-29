// A person at a session in a place, with agents beside it, for the plugin's page tests.
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	Question,
	type RequestId,
	type SessionId,
	sessionOf,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { makeThing, makeWorkspace, raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionDefaultsKind, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ids,
	type OpenedPage,
	openPage,
	owner,
	Place,
	TEST_MODEL_PROVIDER,
	TEST_PLACES,
	targetPath,
	testModelProvider,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));

export interface Living extends OpenedPage {
	/** Two places: the page shows a session in the first. */
	readonly shop: WorkspaceId;
	readonly setup: WorkspaceId;
	readonly session: SessionId;
	/** A session called `name` in `place`. */
	readonly sessionIn: (place: WorkspaceId, name: string) => Promise<WorkspaceId>;
	/** Asks the person something, from `workspace`. */
	readonly ask: (workspace: WorkspaceId, question: string, choices: readonly string[]) => Promise<RequestId>;
	readonly goTo: (place: WorkspaceId, session: WorkspaceId) => Promise<void>;
}

/** Opens a page whose sessions run on a model that gives `script` in turn, with the plugins in the folders `more` too. */
export async function living(
	viewport: Viewport,
	script: readonly string[] = ["Done."],
	more: readonly string[] = [],
): Promise<Living> {
	const page = await openPage(
		{ plugins: [ROOT, ...more, TEST_MODEL_PROVIDER, TEST_PLACES], as: owner, viewport },
		context,
	);

	const { server } = page;
	const by = { kind: "person", person: page.as.person } as const;

	const things = async <T>(work: (all: Awaited<ReturnType<typeof thingsOf>>, ctx: Ctx) => Promise<T>): Promise<T> =>
		server.host.root(async (ctx) => work(await thingsOf(ctx), ctx), context);

	const pi = await things(async (all, ctx) => all.pi({}, ctx));

	const placeIn = async (name: string): Promise<WorkspaceId> => {
		const place = await things(
			async (all, ctx) => (await makeWorkspace(all, Place, { workspace: pi, name, input: {}, by }, ctx)).workspace,
		);

		const provider = await testModelProvider(
			server,
			{ workspace: place, by: page.as, script, name: "Demo" },
			context,
		);

		const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
		const defaults = { model, location: null, shared: true, opensWith: null };

		await things(async (all, ctx) =>
			makeThing(all, SessionDefaultsKind, { workspace: place, name: "Defaults", input: { defaults }, by }, ctx),
		);

		return place;
	};

	const [shop, setup] = [await placeIn("Shop"), await placeIn("My setup")];

	const sessionIn = async (workspace: WorkspaceId, name: string) =>
		things(
			async (all, ctx) =>
				(await makeWorkspace(all, SessionWorkspace, { workspace, name, input: {}, by }, ctx)).workspace,
		);

	const goTo = async (place: WorkspaceId, workspace: WorkspaceId) =>
		page.open(targetPath([pi, place, workspace], { kind: "workspace", workspace }));

	const session = sessionOf(await sessionIn(shop, "Update the checkout copy"));
	await goTo(shop, session);

	return {
		...page,
		shop,
		setup,
		session,
		sessionIn,
		goTo,
		ask: async (workspace, question, choices) =>
			things(async (all, ctx) => {
				const input = { question, choices: [...choices] };

				return (await raiseAsServer(all, Question, { workspace, input, why: "", by, key: question }, ctx)).request;
			}),
	};
}

async function thingsOf(ctx: Ctx) {
	return ctx.get(Things, {});
}
