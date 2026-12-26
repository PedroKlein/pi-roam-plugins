// Guard on a session's worker: a gate before every command, terminal key and file the agents ask for, under the rules
// of the nearest Guard. A risky call parks on a request; the answer, or a change of what is allowed, wakes it, and the
// gate then runs again from the top.
import {
	type Context,
	contribute,
	defineFacet,
	epochNow,
	type RequestId,
	reportError,
	type SessionId,
	SessionRequestWrites,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import {
	chord,
	hook,
	RequestSettled,
	type RequestSettledValue,
	raiseAsAgents,
	ToolTask,
	WorkerRuntime,
	withRequestInvocation,
} from "@earendil-works/pi-roam/v1/worker";
import {
	againAll,
	againWhen,
	SessionHarness,
	SessionSettings,
	thingHarness,
} from "@earendil-works/pi-roam/v1/worker/harness";
import {
	Approvals,
	type Approvers,
	approversOf,
	COMMAND_MAX,
	type GuardAnswer,
	type GuardInput,
	GuardKind,
	type GuardSettings,
	listed,
	type Pass,
} from "./contract.ts";
import { guardPlugin } from "./plugin.ts";
import { type Attempt, attemptOf, guards, Terminals } from "./src/attempt.ts";
import { passesOf } from "./src/passes.ts";
import { promptedBy } from "./src/prompted.ts";
import { risksOf } from "./src/rules.ts";
import { commandVerdict, type Finding, fileVerdict, nameOf, type Verdict } from "./src/verdict.ts";

/** What a paused call asked: the request, what a person reads in it, and the arguments that stand for. */
type Asked = Readonly<{
	request: RequestId;
	rules: { readonly rule: string; readonly name: string }[];
	attempt: Attempt;
	args: string;
	approvers?: Approvers;
}>;

const ASKED = guardPlugin.id("asked");

/** The nearest Guard, as the gate uses it. */
interface Held {
	readonly settings: GuardSettings;
	readonly passes: readonly Pass[];
	readonly waiting: (request: RequestId, rules: string[], context: Context) => Promise<unknown>;
	readonly settled: (asked: Asked, context: Context) => Promise<unknown>;
}

type Where = Pick<GuardInput, "folder" | "subagent">;

interface Session {
	readonly id: SessionId;
	readonly terminals: Terminals;
	readonly where: (conversation: Parameters<typeof conversationKey>[0], context: Context) => Promise<Where>;
}

export default defineFacet((host) => {
	const terminals = new Terminals();

	contribute(host, guardPlugin.id("gate"), (self) => {
		const harness = self.registry(SessionHarness);
		const choices = self.registry(SessionSettings);

		const session: Session = {
			id: self.registry(WorkerRuntime).value.session,
			terminals,
			where: async (conversation, context) => {
				const key = conversationKey(conversation);
				const folder = (await harness.value?.location(key, context))?.folder;
				const subagent = choices.value?.known === true ? choices.value.conversations.get(key)?.name : undefined;

				return { ...(folder !== undefined && { folder }), ...(subagent !== undefined && { subagent }) };
			},
		};

		thingHarness(self, GuardKind, (things) => {
			// Nearest last.
			const nearest = things.at(-1);
			const use = nearest === undefined ? undefined : withTicks(nearest.ref, "use");

			if (use === undefined) {
				return {};
			}

			const held: Held = {
				settings: use.settings.value,
				passes: use.passes.value,
				waiting: async (request, rules, context) => use.waiting({ request, rules }, context),
				settled: async ({ request, rules }, context) => use.settled({ request, rules }, context),
			};

			return {
				hooks: [gate(session, held)],
				again: againAll(
					againWhen([use.settings], (value) => value),
					againWhen([use.passes], (value) => value),
				),
			};
		});
	});
});

function gate(session: Session, held: Held) {
	return hook(ToolTask, {
		beforeTool: async (call, api, context) => {
			if (!guards(call.name)) {
				return undefined;
			}

			const args = JSON.stringify(call.arguments);
			const asked = await api.memo<Asked>(ASKED, context);

			if (asked !== undefined && asked.args !== args) {
				return { block: "This call changed after a person was asked about it." };
			}

			// What was asked stays what is judged: a worker started since has forgotten what its terminals had typed.
			const attempt = asked?.attempt ?? attemptOf(call.name, call.arguments, call.id, session.terminals);

			if (attempt === undefined) {
				return undefined;
			}

			const refused = (block: string) => {
				if (attempt.terminal !== undefined) {
					session.terminals.unsent(call.id, attempt.terminal);
				}

				return { block };
			};

			const answer = asked === undefined ? undefined : await api.readSignal(RequestSettled, asked.request, context);

			if (asked !== undefined && answer?.kind === "value") {
				await noted(held.settled(asked, context), context);

				const refusal = refusalOf(answer.value);

				return refusal === undefined ? undefined : refused(refusal);
			}

			const verdict = verdictOn(attempt, held, session.id);

			if (verdict.action !== "ask") {
				if (asked !== undefined) {
					await withdraw(session.id, asked.request, context);
					await noted(held.settled(asked, context), context);
				}

				return verdict.action === "allow" ? undefined : refused(blockedBy(verdict.findings, held.settings));
			}

			if (attempt.text.length > COMMAND_MAX) {
				return refused(
					`This command is too long to show a person whole (${String(attempt.text.length)} characters).`,
				);
			}

			// A question already asked keeps who may answer it.
			const approvers = asked === undefined ? approversOf(held.settings) : (asked.approvers ?? "participant");
			const prompted = await promptedBy(api, context);

			const input = {
				command: attempt.text,
				kind: attempt.kind,
				rules: verdict.findings.map(({ rule, ranges }) => ({
					rule,
					name: nameOf(held.settings, rule),
					ranges: [...ranges],
				})),
				...placed(await session.where(api.conversationId, context), attempt),
				...(prompted !== undefined && { prompted }),
			} satisfies GuardInput;

			const invocation = { conversationId: api.conversationId, callId: call.id, taskId: api.taskId };
			let receipt: Awaited<ReturnType<typeof raiseAsAgents>>;

			try {
				receipt = await raiseAsAgents(
					Approvals[approvers],
					{ input, why: risksOf(input.rules.map(({ rule }) => rule)) },
					withRequestInvocation(invocation, context),
				);
			} catch (error) {
				if (asked === undefined) {
					throw error;
				}

				// The plugin is being reloaded: the request already asked still wakes the call.
				return { sleep: { signals: [RequestSettled.key(asked.request)] } };
			}

			if (asked === undefined) {
				const rules = input.rules.map(({ rule, name }) => ({ rule, name }));
				await api.memo<Asked>(ASKED, { request: receipt.request, rules, attempt, args, approvers }, context);

				if (approvers === "editor") {
					await noted(
						held.waiting(
							receipt.request,
							rules.map(({ name }) => name),
							context,
						),
						context,
					);
				}
			}

			// Closed with no wake to come: its session was archived while it waited.
			if (receipt.status !== "open" && receipt.status !== "resolved") {
				return refused(refusalOf({ status: receipt.status }) ?? "");
			}

			return { sleep: { signals: [RequestSettled.key(receipt.request)] } };
		},
	});
}

/** Waits for a note to the Guard, which the call goes on without. */
async function noted(note: Promise<unknown>, context: Context): Promise<void> {
	await note.catch((error: unknown) => {
		reportError("guard: a question's state wasn't recorded", error, context);
	});
}

function verdictOn({ kind, text }: Attempt, { settings, passes }: Held, session: SessionId): Verdict {
	const passed = new Set(passesOf(passes, session, epochNow()).map(({ rule }) => rule));

	return (kind === "read" || kind === "change" ? fileVerdict : commandVerdict)(text, settings, passed);
}

function placed(where: Where, { cwd, terminal }: Attempt): Pick<GuardInput, "folder" | "subagent" | "terminal"> {
	const inside = where.folder === undefined || cwd === undefined ? cwd : `${where.folder}/${cwd}`;
	const folder = cwd?.startsWith("/") === true ? cwd : (inside ?? where.folder);

	return { ...where, ...(folder !== undefined && { folder }), ...(terminal !== undefined && { terminal }) };
}

const blockedBy = (findings: readonly Finding[], settings: GuardSettings): string =>
	`Guard blocks this here (${listed(findings.map(({ rule }) => nameOf(settings, rule)))}), and nobody was asked. ` +
	"Don't look for a way around it: say what you need, or go another way.";

/** What the agent is told when its call won't run; nothing when it may. */
function refusalOf({ status, result }: RequestSettledValue): string | undefined {
	switch (status) {
		case "resolved": {
			const answer = result as GuardAnswer;

			if (answer.decision !== "deny") {
				return undefined;
			}

			return answer.note === undefined ? DENIED : `${DENIED} They say: ${answer.note}`;
		}

		case "declined":
			return DENIED;
		case "expired":
			return "Nobody allowed this in time, so it didn't run.";
		case "closed":
			return "The question was closed before an answer, so this didn't run.";
	}
}

const DENIED = "A person denied this, so it didn't run. Don't try it another way.";

/** Takes back a question that what is allowed now has answered. One that can't be only stays open. */
async function withdraw(session: SessionId, request: RequestId, context: Context): Promise<void> {
	await chord(
		async (ctx) => (await ctx.get(SessionRequestWrites, { session })).withdraw({ request }, ctx),
		context,
	).catch((error: unknown) => {
		reportError("guard: the question wasn't withdrawn", error, context);
	});
}
