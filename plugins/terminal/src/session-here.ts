// What the page holds of a session's terminals: Roam's own list, what the session's worker does, and where Pi works.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { Location } from "@earendil-works/pi-roam/v1/harness";
import { type Held, type PlainAccess, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { useSessionAgent } from "@earendil-works/pi-roam/v1/web/sessions";
import { Runner, type Wait } from "../contract.ts";
import { type TerminalRow, Terminals } from "./roam-terminals.ts";

const ROWS = ["terminals"] as const;
const WORKS = ["main", "location", "conversations"] as const;
const WAITS = ["waits"] as const;

type HeldRunner = Held<typeof Runner, typeof WAITS>;

export interface SessionHere {
	readonly session: SessionId;
	readonly rows: readonly TerminalRow[];
	readonly terminals: PlainAccess<typeof Terminals>;
	/** Nothing while the session's worker doesn't answer. */
	readonly runner: HeldRunner | undefined;
	readonly waits: readonly Wait[];
	/** Where Pi works now; `null` for a session without a folder. */
	readonly works: Location | null;
	/** Whether the person may open terminals on the machine Pi works on. */
	readonly mayOpen: boolean;
	/** A machine a person may use, for a session without a folder. */
	readonly anyMachine: Location["machine"] | undefined;
	readonly machineOf: (location: Pick<Location, "machine">) => string;
}

/** Nothing while it loads, or for who isn't let in. */
export function useSessionHere(session: SessionId): SessionHere | undefined {
	const terminals = useHeld(Terminals, { session }, ROWS);
	const runner = useHeld(Runner, { session }, WAITS);
	const agent = useSessionAgent(session, WORKS);
	const machines = useMachines(session);

	if (terminals.kind !== "ready" || agent.kind !== "ready" || machines.kind !== "ready") {
		return undefined;
	}

	const { main, location, conversations } = agent.held.data;
	const chat = conversations.rows.find(({ conversation }) => conversation === main);
	const works = chat === undefined ? location : chat.location;
	const held = runner.kind === "ready" ? runner.held : undefined;

	return {
		session,
		rows: terminals.held.data.terminals.rows,
		terminals: terminals.held.plain,
		runner: held,
		waits: held?.data.waits ?? [],
		works,
		mayOpen:
			held?.can.configure !== undefined &&
			(works === null || machines.rows.some((row) => row.machine === works.machine && row.access === "use")),
		anyMachine: machines.rows.find(({ access }) => access === "use")?.machine,
		machineOf: ({ machine }) => machines.rows.find((row) => row.machine === machine)?.name ?? "",
	};
}
