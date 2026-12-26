// Pi names a session by its first message. While it still has that name, this asks for a title and gives it, so a name
// a person or an agent chose stays. A conversation that says too little yet is asked about again after its next answer.
import {
	type Context,
	contribute,
	type FacetHost,
	type PiRoamPrincipal,
	until,
	Workspace,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { conversationId, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { type Conversation, WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import {
	type KnownSettings,
	type OpenHarness,
	SessionHarness,
	SessionSettings,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { titlesPlugin } from "../plugin.ts";
import { WriteTitle } from "./writing.ts";

/** How much of a first message Pi keeps as the name. */
const PI_NAME_MAX = 100;

const FIRST_ENTRIES = 20;

export function nameByTitle(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, titlesPlugin.id("naming"), (self) => {
		const { session } = self.registry(WorkerRuntime).value;
		const harnesses = self.registry(SessionHarness);
		const settings = self.registry(SessionSettings);

		self.onLive(async (ctx) => {
			const { main } = (await until(settings, (now) => now?.known === true, ctx)) as KnownSettings;
			const open = await until(harnesses, (now) => now !== undefined && !now.closing, ctx);
			await open?.ready(ctx);
			const conversation = await open?.durable.conversation(conversationId(main), ctx);
			const place = await ctx.get(Workspace, { workspace: session });
			const activity = withTicks(place, "present")?.activity;

			if (open === undefined || conversation === undefined || activity === undefined) {
				return;
			}

			let { name } = place.info.value;

			while (name !== (await firstSaid(conversation, ctx))) {
				({ name } = await until(place.info, (info) => info.name !== name, ctx));
			}

			while (place.info.value.name === name) {
				const asked = Date.now();
				const title = await writeTitle(open.durable, conversation, ctx);

				if (title !== undefined) {
					if (place.info.value.name === name) {
						await withTicks(place, "rename")?.setName({ name: title }, ctx);
					}

					return;
				}

				await until(activity, (now) => now.attention !== "working" && now.touchedAt > asked, ctx);
			}
		});
	});
}

async function writeTitle(
	durable: OpenHarness["durable"],
	conversation: Conversation,
	ctx: Context,
): Promise<string | undefined> {
	const task = await conversation.commit(
		async (tx) =>
			tx.createTask(
				WriteTitle,
				{},
				{ ownership: { kind: "conversation" }, conversationId: conversation.id, background: true },
			),
		ctx,
	);

	const { outcome } = (await durable.waitForTask(task, ctx)).state;

	return outcome.status === "completed" && outcome.result.title !== "" ? outcome.result.title : undefined;
}

/** The name Pi takes from the first message of `conversation`. */
async function firstSaid(conversation: Conversation, ctx: Context): Promise<string | undefined> {
	const { items } = await conversation.entries({ order: "ascending" }, FIRST_ENTRIES, undefined, ctx);
	const first = items.find((entry) => inputAuthor(entry) !== undefined);
	const content = first?.model?.[0]?.content;

	if (first === undefined || content === undefined || typeof content === "string") {
		return undefined;
	}

	const said = saidParts<{ readonly type: string; readonly text?: string }>(content, first)[0]?.text ?? "";

	return said
		.replace(/[\s\p{Cc}]+/gu, " ")
		.trim()
		.slice(0, PI_NAME_MAX)
		.trimEnd();
}
