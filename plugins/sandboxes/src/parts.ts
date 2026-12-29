// What other plugins add to the containers: their variables, and the calls that keep their files up to date.
import { BACKGROUND_CONTEXT, type Ctx, type PiRoamPrincipal, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ContainerPart, SessionContainer } from "../contract.server.ts";
import type { PartNow } from "../contract.ts";
import { sandboxesPlugin } from "../plugin.ts";
import { turnsOfSessions } from "./turns.ts";

const SHELL_SECONDS = 30;
/** A first call can clone what is big. */
const FIRST_MINUTES = 45;
const LATER_MINUTES = 5;

type ServerCtx = Ctx<PiRoamPrincipal>;
type Shell = (text: string, args: readonly string[], options: { input?: string; seconds: number }) => Promise<string>;

interface Given {
	readonly parts: () => readonly ContainerPart[];
	/** Parts act as the server, whoever started the sandbox. */
	readonly asServer: <T>(step: (ctx: ServerCtx) => Promise<T>, context: typeof BACKGROUND_CONTEXT) => Promise<T>;
	readonly show: (session: string, parts: readonly PartNow[]) => void;
	readonly report: (what: string, error: unknown) => void;
}

export interface UpdatingParts {
	readonly isBusy: (session: string) => boolean;
	/** What a new container has set. */
	readonly variables: () => Readonly<Record<string, string>>;
	/** For a new container. Rejects at the first part that fails. */
	readonly first: (session: string, shell: Shell) => Promise<void>;
	/** Calls every part, also after one failed. `isRunning` says no once the container is gone. */
	readonly again: (session: string, isRunning: () => boolean, shell: Shell) => Promise<void>;
	readonly forget: (session: string) => void;
}

export function updatingParts({ parts, asServer, show, report }: Given): UpdatingParts {
	const turns = turnsOfSessions();
	const workedAt = new Map<string, number>();
	const problems = new Map<string, string>();
	const keyOf = (session: string, { name }: ContainerPart): string => `${session} ${name}`;

	const call = async (part: ContainerPart, container: SessionContainer): Promise<void> => {
		const minutes = container.isNew ? FIRST_MINUTES : LATER_MINUTES;
		let timer: NodeJS.Timeout | undefined;

		const late = new Promise<never>((_resolve, reject) => {
			timer = setTimeout(() => {
				reject(new Error(`It took over ${String(minutes)} minutes`));
			}, minutes * 60_000);
		});

		try {
			await Promise.race([asServer(async (ctx) => part.update(container, ctx), BACKGROUND_CONTEXT), late]);
		} finally {
			clearTimeout(timer);
		}
	};

	const showAll = (session: string): void => {
		show(
			session,
			parts().map((part) => {
				const problem = problems.get(keyOf(session, part)) ?? "";

				return {
					name: part.name,
					problem,
					workedAt: problem === "" ? 0 : (workedAt.get(keyOf(session, part)) ?? 0),
				};
			}),
		);
	};

	const containerFor = (session: string, isNew: boolean, shell: Shell): SessionContainer => ({
		session: session as SessionId,
		isNew,
		shell: async (text, args = [], { input, seconds = SHELL_SECONDS } = {}) =>
			shell(text, args, { seconds, ...(input === undefined ? {} : { input }) }),
	});

	return {
		isBusy: turns.isBusy,
		variables: (): Readonly<Record<string, string>> => {
			const from = new Map<string, { readonly by: string; readonly value: string }>();

			for (const { name: by, variables } of parts()) {
				for (const [name, value] of Object.entries(variables)) {
					const other = from.get(name);

					if (other !== undefined && other.value !== value) {
						throw new Error(`${other.by} and ${by} both set the variable ${name}`);
					}

					from.set(name, { by, value });
				}
			}

			return Object.fromEntries([...from].map(([name, { value }]) => [name, value]));
		},
		first: async (session: string, shell: Shell): Promise<void> =>
			turns.take(session, async () => {
				for (const part of parts()) {
					await call(part, containerFor(session, true, shell)).catch((error: unknown) => {
						throw new Error(`${part.name} couldn't get the sandbox ready: ${wordsOf(error)}`, { cause: error });
					});

					workedAt.set(keyOf(session, part), Date.now());
					problems.delete(keyOf(session, part));
				}

				showAll(session);
			}),
		again: async (session: string, isRunning: () => boolean, shell: Shell): Promise<void> =>
			turns.take(session, async () => {
				for (const part of parts()) {
					const key = keyOf(session, part);

					try {
						await call(part, containerFor(session, false, shell));
						workedAt.set(key, Date.now());
						problems.delete(key);
					} catch (error) {
						if (!isRunning()) {
							return;
						}

						if (!problems.has(key)) {
							report(`${sandboxesPlugin.name}: ${part.name} failed in the sandbox of session ${session}`, error);
						}

						problems.set(key, wordsOf(error));
					}
				}

				if (isRunning()) {
					showAll(session);
				}
			}),
		forget: (session: string): void => {
			for (const part of parts()) {
				workedAt.delete(keyOf(session, part));
				problems.delete(keyOf(session, part));
			}

			show(session, []);
		},
	};
}

const wordsOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));
