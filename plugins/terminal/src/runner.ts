// What a session's worker does for the page: it types an app's command, finds the folders to open in, and says what Pi
// waits for.
import {
	type Context,
	type FacetHost,
	invalid,
	type PiRoamPrincipal,
	type Reference,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { admitBySessionAccess, type ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
import type { OpenHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { SessionHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { Runner, WorkstreamOf } from "../contract.ts";
import { checkoutAt, checkoutsFrom, folderOfRepo } from "./checkouts.ts";
import { mainChat } from "./main-chat.ts";
import { Terminals, TerminalTools } from "./roam-terminals.ts";
import { loginOutput, quote } from "./shell.ts";
import { stopWaiting, Waits, waitFor } from "./waiting.ts";
import { lastLines } from "./words-for-pi.ts";

const PROMPT_MS = 10_000;
const QUIET_MS = 150;
const NONE = { waits: [] };

/** Serves `Runner` in a session. */
export function serveRunner(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		Runner,
		({ session }, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const { opened, known, mainOf } = mainChat(self);
			const tools = self.get(TerminalTools, { session });
			const terminals = self.get(Terminals, { session });
			const workstream = self.get(WorkstreamOf, { session });

			const works = async (ctx: Context) => {
				const open = await opened(ctx);

				return here(open, await open.location((await known(ctx)).main, ctx), ctx);
			};

			const at = async (terminal: TerminalId, ctx: Context) => {
				const { windows } = await tools.list({}, ctx);

				return here(await opened(ctx), windows.find((window) => window.terminal === terminal)?.location, ctx);
			};

			return {
				waits: () =>
					self.derive(
						[
							self.follow(harness, async (open: OpenHarness, observer, ctx) => {
								await open.durable.commit(async (tx) => {
									await tx.doc(Waits);
								}, ctx);

								return (
									(await open.durable.observeDoc(Waits, observer, ctx)) ?? {
										value: NONE,
										detach: () => undefined,
									}
								);
							}),
						],
						([{ waits }]) => waits,
					),
				checkout: async ({ terminal }, ctx) => {
					const { env, location } = await at(terminal, ctx);

					return checkoutAt(env, location.folder, ctx);
				},
				tail: async ({ terminal, lines }, ctx) => {
					const target = { kind: "terminal", terminal } as const;

					return lastLines((await tools.capture({ target, scrollback: lines }, ctx)).output, lines);
				},
				checkouts: async (_args, ctx) => {
					const { env, location } = await works(ctx);

					return checkoutsFrom(env, location.folder, await workstream.repos({}, ctx), ctx);
				},
				folderOf: async ({ repo }, ctx) => {
					const { env, location } = await works(ctx);
					const folder = await folderOfRepo(env, location.folder, repo, ctx);

					return folder === undefined ? null : { ...location, folder: folder as Location["folder"] };
				},
				missing: async ({ programs }, ctx) => {
					const { env, location } = await works(ctx);
					const looks = programs.map((each) => `command -v ${quote(each)} >/dev/null 2>&1 || echo ${quote(each)}`);
					const out = await loginOutput(env, looks.join("; "), location.folder, ctx);

					return (out ?? "").split("\n").filter((line) => programs.includes(line));
				},
				run: async ({ terminal, command, wait }, ctx) => {
					await prompted(tools, terminal, ctx);

					if (wait !== undefined) {
						const open = await opened(ctx);
						const { id } = await mainOf(open, ctx);
						await waitFor(open, id, { session, terminals, tools }, { terminal, ...wait }, ctx);
					}

					await typeApp(tools, terminal, command, ctx);

					return null;
				},
				stopWaiting: async ({ id }, ctx) => {
					await stopWaiting(await opened(ctx), id, ctx);

					return null;
				},
			};
		},
		{ admit: admitBySessionAccess(Runner) },
	);
}

type Tools = Reference<typeof TerminalTools>;

/** Resolves once the new terminal's shell reads what is typed. */
export async function prompted(tools: Tools, terminal: TerminalId, context: Context): Promise<void> {
	const target = { kind: "terminal", terminal } as const;
	const prompt = { until: "match", pattern: "\\S", ignoreCase: false, timeoutMs: PROMPT_MS } as const;
	const quiet = { until: "quiet", quietMs: QUIET_MS, timeoutMs: PROMPT_MS } as const;

	await tools.read({ target, wait: prompt }, context);
	await tools.read({ target, wait: quiet }, context);
}

/** Types an app's command into the terminal's shell, which ends with it and with its exit code. */
export async function typeApp(tools: Tools, terminal: TerminalId, command: string, context: Context): Promise<void> {
	const target = { kind: "terminal", terminal } as const;
	await tools.send({ key: uuidv7(), target, keys: [`${command}; exit`, "Enter"] }, context);
}

async function here(
	open: OpenHarness,
	location: Location | undefined | null,
	context: Context,
): Promise<{ readonly env: ExecutionEnv; readonly location: Location }> {
	const env = location === undefined || location === null ? undefined : await open.env(location, context);

	if (location === undefined || location === null || env === undefined) {
		throw invalid("args", "Pi works in no folder here.");
	}

	return { env, location };
}
