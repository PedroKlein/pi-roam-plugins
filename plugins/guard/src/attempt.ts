// What a tool call is about to do, as Guard judges it.
import type { JsonObject } from "@earendil-works/pi-roam/v1/worker";
import type { GuardInput } from "../contract.ts";
import { EMPTY, type Line, typed } from "./typing.ts";

export type Attempt = Readonly<{
	kind: GuardInput["kind"];
	/** The command, or the path of the file. */
	text: string;
	terminal?: string;
	/** Where it runs, relative to the conversation's folder. */
	cwd?: string;
}>;

interface Typing {
	readonly call: string;
	readonly was: Line;
	readonly now: Line;
}

const named = (value: unknown): string | undefined =>
	typeof value === "string" || typeof value === "number" ? String(value) : undefined;

/** The line each terminal of a session has on it, by what the agents typed. Gone when the session's worker stops. */
export class Terminals {
	private readonly typing = new Map<string, Typing>();

	/** What call `call` sends off by typing `keys` into `window`. A call paused and run again counts once. */
	sent(call: string, window: string, keys: readonly string[]): string {
		const last = this.typing.get(window);
		const was = last?.call === call ? last.was : (last?.now ?? EMPTY);
		const { sent, line } = typed(was, keys);
		this.typing.set(window, { call, was, now: line });

		return sent.trimEnd();
	}

	/** Forgets the keys of `call`, which was refused. */
	unsent(call: string, window: string): void {
		const last = this.typing.get(window);

		if (last?.call === call) {
			this.typing.set(window, { ...last, now: last.was });
		}
	}
}

const OPEN = "pi__terminals__tools__open";

const SEND = "pi__terminals__tools__send";

const GUARDED = new Set(["bash", "read", "write", "edit", OPEN, SEND]);

/** Whether Guard has a say in the calls of tool `name`. */
export const guards = (name: string): boolean => GUARDED.has(name);

/** What the call of tool `name` attempts, or nothing when it runs and opens nothing. */
export function attemptOf(name: string, args: JsonObject, call: string, terminals: Terminals): Attempt | undefined {
	const text = named(args["command"]);
	const path = named(args["path"]);

	switch (name) {
		case "bash":
			return text === undefined ? undefined : { kind: "command", text };
		case "read":
			return path === undefined ? undefined : { kind: "read", text: path };
		case "write":
		case "edit":
			return path === undefined ? undefined : { kind: "change", text: path };
		case OPEN: {
			const cwd = named(args["cwd"]);
			const terminal = named(args["name"]) ?? "new";

			return text === undefined
				? undefined
				: { kind: "terminal", text, terminal, ...(cwd !== undefined && { cwd }) };
		}

		case SEND: {
			const terminal = named(args["window"]) ?? "";
			const keys = Array.isArray(args["keys"]) ? args["keys"].filter((key) => typeof key === "string") : [];
			const sent = terminals.sent(call, terminal, keys);

			return sent === "" ? undefined : { kind: "terminal", text: sent, terminal };
		}

		default:
			return undefined;
	}
}
