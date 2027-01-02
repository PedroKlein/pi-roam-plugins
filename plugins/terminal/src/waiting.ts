// Pi goes on when a terminal ends or prints something. A background task watches, also over a restart of the worker,
// and tells the conversation that waits.
import {
	type Context,
	type Ctx,
	epochNow,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	type SessionId,
	until,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { type ConversationId, chord, defineDoc, defineTask, type TaskRuntime } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { type Wait, type Went, WentEntry } from "../contract.ts";
import { terminalPlugin } from "../plugin.ts";
import { Terminals, TerminalTools } from "./roam-terminals.ts";
import { lastLines, tookWords } from "./words-for-pi.ts";

const LOOK_MS = 1000;
/** A job in a shell is only seen by asking its machine. */
const LOOKS_PER_JOB_CHECK = 5;
const RETRY_MS = 5000;
const LINES_TOLD = 30;
const SCROLLBACK = 2000;
/** So many lines in a row tell where the scrollback starts now. */
const LINES_ALIKE = 500;
const DONE = { status: "terminal", outcome: { status: "completed", result: null } } as const;

export const Waits = defineDoc<{ waits: Wait[] }>({
	kind: terminalPlugin.id("waits"),
	version: 1,
	scope: "session",
	initial: () => ({ waits: [] }),
	checkpointWhen: () => true,
});

type Watching = Wait & {
	readonly session: SessionId;
	/** It runs in a shell that stays, so the end of its job is the end. */
	readonly isJob: boolean;
	/** How many lines were there before, the typed command too. */
	readonly from: number;
};

type Runtime = TaskRuntime<Watching, { phase: "watch" }, null, object>;

export const Watch = defineTask<Watching, { phase: "watch" }, null>({
	name: terminalPlugin.id("watch"),
	version: 1,
	initial: () => ({ phase: "watch" }),
	phases: {
		watch: async (task, runtime, context) => {
			const wait = task.input;
			let went: Went | undefined;

			try {
				went = await chord(async (ctx) => watched(wait, runtime, ctx), context);
			} catch (error) {
				runtime.signal.throwIfAborted();
				runtime.report(error);
				await runtime.sleepUntil(runtime.now() + RETRY_MS, { phase: "watch" }, context);

				return;
			}

			const conversation = await runtime.conversation(runtime.conversationId, context);

			await runtime.commit(async (tx) => {
				const doc = await tx.doc(Waits);
				const at = doc.waits.findIndex(({ id }) => id === wait.id);

				if (went === undefined || at < 0) {
					return DONE;
				}

				doc.waits.splice(at, 1);

				await conversation?.admit(tx, {
					type: "input",
					whenBusy: "steer",
					onAbort: "keep",
					content: told(went),
					entry: { kind: WentEntry.kind, data: went },
				});

				// After the message: a commit reads no table once it wrote one.
				if ("printed" in went.how) {
					const { pattern: _heard, ...rest } = wait;
					await startWatching(tx, runtime.conversationId, { ...rest, id: uuidv7() });
				}

				return DONE;
			}, context);
		},
	},
	abort: async (_task, runtime, context) =>
		runtime.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }), context),
});

type Tx = Parameters<Parameters<OpenHarness["durable"]["commit"]>[0]>[0];

async function startWatching(tx: Tx, conversationId: ConversationId, watching: Watching): Promise<void> {
	const { session: _session, isJob: _isJob, from: _from, ...wait } = watching;
	(await tx.doc(Waits)).waits.push(wait);
	await tx.createTask(Watch, watching, { ownership: { kind: "conversation" }, conversationId, background: true });
}

/** A session's terminals, held by whoever asks. */
export interface TerminalsHeld {
	readonly session: SessionId;
	readonly terminals: Reference<typeof Terminals>;
	readonly tools: Reference<typeof TerminalTools>;
}

export interface WaitFor {
	readonly terminal: TerminalId;
	readonly pattern?: string | undefined;
}

/** Makes `conversation` go on when the terminal ends, and already when it prints `pattern`. */
export async function waitFor(
	{ durable }: OpenHarness,
	conversation: ConversationId,
	{ session, terminals, tools }: TerminalsHeld,
	{ terminal, pattern }: WaitFor,
	context: Context,
): Promise<void> {
	const { rows } = await until(terminals.terminals, () => true, context);
	const row = rows.find((each) => each.terminal === terminal);

	if (row === undefined) {
		throw invalid("args", "This terminal was closed.");
	}

	if (pattern !== undefined && patternOf(pattern) === undefined) {
		throw invalid("args", `This is no regular expression: ${pattern}`);
	}

	const { windows } = await tools.list({}, context);
	const shown = windows.find((each) => each.terminal === terminal);

	const watching: Watching = {
		id: uuidv7(),
		session,
		terminal,
		name: row.name === "" ? `Terminal ${String(row.number)}` : row.name,
		since: row.openedAt,
		isJob: shown?.foreground !== undefined,
		from: pattern === undefined ? 0 : (await linesIn(tools, terminal, context)).length,
		...(pattern !== undefined && { pattern }),
	};

	await durable.commit(async (tx) => {
		const doc = await tx.doc(Waits);
		doc.waits = doc.waits.filter((wait) => wait.terminal !== terminal);
		await startWatching(tx, conversation, watching);
	}, context);
}

/** Pi no longer waits; the terminal runs on. */
export async function stopWaiting({ durable }: OpenHarness, id: string, context: Context): Promise<void> {
	await durable.commit(async (tx) => {
		const doc = await tx.doc(Waits);
		doc.waits = doc.waits.filter((wait) => wait.id !== id);
	}, context);
}

/** Waits for the end or the printed line; nothing when nobody waits any more. */
async function watched(wait: Watching, runtime: Runtime, ctx: Ctx<PiRoamPrincipal>): Promise<Went | undefined> {
	const live = await ctx.get(Terminals, { session: wait.session });
	const following = await Promise.all([live.terminals.watch(ctx), live.screens.watch(ctx)]);

	try {
		return await looked(wait, live, runtime, ctx);
	} finally {
		await Promise.all(following.map(async (each) => each.stop()));
	}
}

async function looked(
	wait: Watching,
	{ terminals, screens }: Reference<typeof Terminals>,
	runtime: Runtime,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Went | undefined> {
	const { session, terminal, name, since } = wait;
	const tools = await ctx.get(TerminalTools, { session });
	const pattern = wait.pattern === undefined ? undefined : patternOf(wait.pattern);
	const output = async () => linesIn(tools, terminal, ctx);

	const went = async (how: Went["how"]): Promise<Went> => ({
		terminal,
		name,
		how,
		tookMs: Math.max(0, epochNow() - since),
		lines: "closed" in how ? "" : lastLines((await output()).join("\n"), LINES_TOLD),
	});

	let { from } = wait;
	let before: readonly string[] = [];
	let printedAt = 0;
	let isIdle = false;

	for (let look = 0; ; look += 1) {
		const row = terminals.value.rows.find((each) => each.terminal === terminal);

		if (row === undefined) {
			return went({ closed: true });
		}

		if (row.run.kind === "ended") {
			return went({ exitCode: row.run.exitCode });
		}

		const { outputAt = 0 } = screens.value.rows.find((each) => each.terminal === terminal) ?? {};

		if (pattern !== undefined && outputAt !== printedAt) {
			printedAt = outputAt;
			const lines = await output();
			from = lines.length < from ? 0 : Math.max(0, from - goneFrom(before, lines));
			before = lines;
			const line = lines.slice(from).find((each) => pattern.test(each));

			if (line !== undefined) {
				return went({ printed: line.trim().slice(0, 500) });
			}
		}

		if (wait.isJob && look % LOOKS_PER_JOB_CHECK === 0) {
			const { windows } = await tools.list({}, ctx);
			const window = windows.find((each) => each.terminal === terminal);
			const isOver = window?.running === true && window.foreground === undefined;

			// Between two commands of one line nothing runs either.
			if (isOver && isIdle) {
				return went({ exitCode: null });
			}

			isIdle = isOver;
		}

		if ((await runtime.snapshot(Waits, ctx))?.waits.some(({ id }) => id === wait.id) !== true) {
			return undefined;
		}

		await pause(LOOK_MS, runtime.signal);
	}
}

/** How many of the lines `before` left the full scrollback at its top since. */
function goneFrom(before: readonly string[], now: readonly string[]): number {
	if (before.length < SCROLLBACK) {
		return 0;
	}

	const first = now.slice(0, LINES_ALIKE);
	const gone = before.findIndex((_line, at) => first.every((line, index) => line === before[at + index]));

	return gone < 0 ? before.length : gone;
}

async function linesIn(
	tools: TerminalsHeld["tools"],
	terminal: TerminalId,
	context: Context,
): Promise<readonly string[]> {
	const target = { kind: "terminal", terminal } as const;
	const { output } = await tools.capture({ target, scrollback: SCROLLBACK }, context);

	return output.trimEnd().split("\n");
}

async function pause(ms: number, signal: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		const stop = () => {
			clearTimeout(timer);
			reject(signal.reason as Error);
		};

		const timer = setTimeout(() => {
			signal.removeEventListener("abort", stop);
			resolve();
		}, ms);

		signal.addEventListener("abort", stop, { once: true });
	});
}

function patternOf(text: string): RegExp | undefined {
	try {
		return new RegExp(text, "i");
	} catch {
		return undefined;
	}
}

function told({ name, how, tookMs, lines }: Went): string {
	const took = tookWords(tookMs);

	if ("closed" in how) {
		return `Someone closed the terminal "${name}" after ${took}, before what ran in it ended.`;
	}

	const first =
		"printed" in how
			? `The terminal "${name}" printed what you wait for, after ${took}. It still runs, and you hear when it ends.`
			: `The terminal "${name}" ended after ${took}${how.exitCode === null ? "" : ` with exit code ${String(how.exitCode)}`}.`;

	return `${first} Its last lines:\n\n${lines}`;
}
