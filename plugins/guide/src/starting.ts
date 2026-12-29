// Starts Guide's sessions from the page: the demo, and the agent that sets up a gateway.

import {
	type Ctx,
	idOf,
	PI_WORKSPACE,
	type SessionId,
	type ThingId,
	ThingsList,
	until,
	uuidv7,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, ROOT_MAIN } from "@earendil-works/pi-roam/v1/sessions";
import { useAction, useHost, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { firstOffered } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { Home, Shelf, Stage } from "../contract.ts";
import { messages } from "../messages.ts";
import { GATEWAY } from "./catalog.ts";
import type { Standings } from "./standing.ts";

export interface Starting {
	readonly start: () => Promise<void>;
	readonly pending: boolean;
	readonly error: string | undefined;
}

export function useDemo(): Starting {
	const { t } = useMessages(messages);

	return useStarting(async (ctx) => {
		const session = await (await stageIn(await homeOf(t("guide"), ctx), ctx)).demo({}, ctx);
		await send(session, t("demoFirst"), ctx);

		return session;
	});
}

/** The model a new session here would run on. */
export function useSetupModel(providers: Standings["providers"]): ModelChoice | undefined {
	const nearest = useNearestDefaults(PI_WORKSPACE);
	const usual = nearest.kind === "ready" ? nearest.defaults?.model : undefined;
	const isHere = providers.some(({ provider }) => provider === usual?.provider);

	return (isHere ? usual : firstOffered(providers)) ?? undefined;
}

/** Sets up `gateway`, or a new one, with an agent on `model` that may change it and nothing else. */
export function useGatewaySetup(gateway: ThingId | undefined, model: ModelChoice | undefined): Starting {
	const { t } = useMessages(messages);

	return useStarting(async (ctx) => {
		if (model === undefined) {
			throw new Error(t("providerMissing"));
		}

		const pi = await ctx.get(Workspace, { workspace: PI_WORKSPACE });
		const make = withTicks(pi, "make");
		const share = withTicks(pi, "share");

		if (make === undefined || share === undefined) {
			throw new Error(t("ownerSetsUp"));
		}

		const thing = gateway ?? (await make.makeThing({ kind: GATEWAY, name: t("models"), input: {} }, ctx)).thing;
		const session = await (await stageIn(await homeOf(t("guide"), ctx), ctx)).setUp({ gateway: thing, model }, ctx);
		await share.setRole({ party: { kind: "agent", session }, role: "admin", thing }, ctx);
		await send(session, t("setupFirst"), ctx);

		return session;
	});
}

function useStarting(work: (ctx: Ctx) => Promise<SessionId>): Starting {
	const host = useHost();
	const links = useLinks();
	const action = useAction();

	const start = async (): Promise<void> => {
		const made = await action.run(async (context) => host.root(work, context));

		if (made.kind === "done") {
			links.open(
				{ kind: "workspace", workspace: made.value as string as WorkspaceId },
				{ kind: "app", app: CodingApp },
			);
		}
	};

	return { start, pending: action.pending, error: action.error };
}

/** The reader's own place for these sessions, made the first time. */
async function homeOf(name: string, ctx: Ctx): Promise<WorkspaceId> {
	const known = await (await ctx.get(Shelf, {})).home({}, ctx);

	if (known !== null) {
		return known;
	}

	const make = withTicks(await ctx.get(Workspace, { workspace: PI_WORKSPACE }), "make");

	if (make === undefined) {
		throw new Error("guide: you can't make a place in this Pi");
	}

	return (await make.makeWorkspace({ kind: Home.name, name, input: {} }, ctx)).workspace;
}

async function stageIn(home: WorkspaceId, ctx: Ctx) {
	const { list } = await ctx.get(ThingsList, { workspace: home, kind: Stage.name, from: "here" });
	const [row] = (await until(list, ({ rows }) => rows.length > 0, ctx)).rows;
	const thing = row === undefined ? undefined : idOf(Stage, row);

	const stage =
		thing === undefined ? undefined : withTicks(await ctx.get(Stage.contract, { workspace: home, thing }), "direct");

	if (stage === undefined) {
		throw new Error("guide: its place has no scripted agent");
	}

	return stage;
}

async function send(session: SessionId, text: string, ctx: Ctx): Promise<void> {
	const chat = withTicks(await ctx.get(AgentConversation, { session, conversation: ROOT_MAIN }), "send");
	await chat?.submit({ parts: [text], whenBusy: "steer", requestId: uuidv7() }, ctx);
}
