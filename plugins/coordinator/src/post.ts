// What coordinators write to each other, on the server: drafted for the card, sent once a person let it, answered once.
import {
	allow,
	constant,
	deny,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	type RequestId,
	type SessionId,
	SessionRequests,
} from "@earendil-works/pi-roam/v1";
import { RequestOutcomeOf, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { Arrived, type Delivered, type Letter, type LetterAnswer, Post, type Reader, SendLetter } from "../contract.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { isCoordinator } from "./desk.ts";
import { type LetterRow, Letters } from "./letters.ts";
import { addressee, mayWork, reachable, readersOf, titleOf } from "./reach.ts";
import { placed, type ServerCtx } from "./standing.ts";
import { answerText, letterText } from "./words.ts";

export function servePost(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Post,
		({ session }, _principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);

			const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, given: ServerCtx): Promise<T> =>
				runtime.value.host.root(async (ctx) => {
					if (!(await isCoordinator(session, ctx))) {
						throw invalid("args", "Only a coordinator writes to another one.");
					}

					return work(ctx);
				}, given);

			return {
				known: async (_args, given) =>
					asServer(
						async (ctx) =>
							(await reachable(session, ctx)).map((each) => ({
								coordinator: each.session,
								place: each.title,
								name: each.name,
							})),
						given,
					),
				write: async ({ to, text }, given) =>
					asServer(async (ctx) => {
						const found = await addressee(session, to, ctx);

						return letterFor(session, found.session, { text, answers: "" }, ctx);
					}, given),
				answer: async ({ message, text }, given) =>
					asServer(async (ctx) => {
						const { from } = await unanswered(message, session, ctx);
						const letter = await letterFor(session, from, { text, answers: message }, ctx);

						if (letter.outsiders.length > 0) {
							return letter;
						}

						await sendAnswer(message, session, text, ctx);

						return null;
					}, given),
				deliver: async ({ request, letter }, given) => {
					// It refuses a request of another session.
					const asked = await (await given.get(SessionRequests, { session })).read({ request }, given);

					if (asked.type !== SendLetter.name) {
						throw invalid("args", "That isn't a message to another coordinator.");
					}

					return asServer(async (ctx) => deliver(session, request, letter, ctx), given);
				},
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session
						? allow({})
						: deny("only a coordinator's own session writes in its name"),
				),
		},
	);
}

async function letterFor(
	from: SessionId,
	to: SessionId,
	{ text, answers }: Pick<Letter, "text" | "answers">,
	ctx: ServerCtx,
): Promise<Letter> {
	const readers = await readersOf(to, ctx);

	return {
		to,
		toName: await titleOf(to, from, ctx),
		fromName: await titleOf(from, to, ctx),
		text,
		answers,
		readers: [...readers],
		outsiders: without(readers, await readersOf(from, ctx)),
	};
}

const without = (readers: readonly Reader[], others: readonly Reader[]): Reader[] =>
	readers.filter(({ person }) => others.every((other) => other.person !== person));

/** Sends what a person let leave, in their words, unless things changed since they were asked. */
async function deliver(from: SessionId, request: RequestId, letter: Letter, ctx: ServerCtx): Promise<Delivered> {
	const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;
	const [sender] = outcome.kind === "resolved" ? outcome.answers : [];
	const result = { to: letter.toName, by: sender?.name ?? "", text: letter.text, why: "" };

	if (sender === undefined || sender.answer === null) {
		return { ...result, state: "declined" };
	}

	const { text } = sender.answer as LetterAnswer;

	try {
		const known = await (await ctx.get(Letters, {})).letter({ id: request }, ctx);

		if (known === null) {
			if (letter.answers === "") {
				await addressee(from, letter.to, ctx);
			}

			const now = await letterFor(from, letter.to, letter, ctx);
			const [unseen] = without(now.outsiders, letter.outsiders);

			if (unseen !== undefined) {
				throw invalid("args", `${unseen.name} can read it there since, but can't open ${letter.fromName}.`);
			}

			await (letter.answers === ""
				? sendLetter({ id: request, from, to: letter.to, text, answered: false }, sender, ctx)
				: sendAnswer(letter.answers, from, text, ctx));
		}
	} catch (error) {
		ctx.abortSignal?.throwIfAborted();

		return { ...result, text, state: "failed", why: error instanceof Error ? error.message : String(error) };
	}

	return { ...result, text, state: "sent" };
}

async function sendLetter(
	row: LetterRow,
	{ person, name = "" }: { readonly person: Reader["person"]; readonly name?: string },
	ctx: ServerCtx,
): Promise<void> {
	const { id, from, to, text } = row;
	const title = await titleOf(from, to, ctx);
	const told = letterText({ id, from: title, by: name, mayWork: await mayWork(to, person, ctx), text });
	await tell(to, told, `The coordinator of ${title}, sent by ${name}`, text, `letter:${id}`, ctx);
	await (await ctx.get(Letters, {})).put(row, ctx);
}

async function sendAnswer(message: string, session: SessionId, text: string, ctx: ServerCtx): Promise<void> {
	const row = await unanswered(message, session, ctx);
	const title = await titleOf(session, row.from, ctx);
	const told = answerText(title, row.text, text);
	await tell(row.from, told, `The coordinator of ${title} answered`, text, `answer:${message}`, ctx);
	await (await ctx.get(Letters, {})).put({ ...row, answered: true }, ctx);
}

async function unanswered(id: string, session: SessionId, ctx: ServerCtx): Promise<LetterRow> {
	const row = await (await ctx.get(Letters, {})).letter({ id }, ctx);

	if (row?.to !== session) {
		throw invalid("args", "No coordinator sent you that message. Its id is in the message itself.");
	}

	if (row.answered) {
		throw invalid("args", "You answered it already. To say more, write a new message with `write_coordinator`.");
	}

	if ((await placed(row.from, ctx)) === undefined) {
		throw invalid("args", "The coordinator that wrote it is archived.");
	}

	return row;
}

async function tell(
	session: SessionId,
	told: string,
	name: string,
	text: string,
	requestId: string,
	ctx: ServerCtx,
): Promise<void> {
	await (await ctx.get(SessionControl, { session })).send(
		{
			text: told,
			entry: { kind: Arrived.kind, data: { text } },
			author: { kind: "plugin", plugin: coordinatorPlugin.name, name },
			requestId,
			whenBusy: "followUp",
		},
		ctx,
	);
}
