// Pi Roam's own two ways to a session's terminals, copied from its `plugins/terminals/own.ts` (1.12.0). It doesn't
// export them, so an update that changes them breaks this plugin.
import {
	arr,
	bool,
	Caller,
	EpochMs,
	int,
	listOf,
	lit,
	method,
	nul,
	obj,
	oneOf,
	opt,
	plugin,
	Server,
	SessionId,
	type Static,
	str,
	TypedPath,
	union,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { Location, LocationInput } from "@earendil-works/pi-roam/v1/harness";
import { TerminalId } from "@earendil-works/pi-roam/v1/terminals";

const terminalsPlugin = plugin("pi.terminals");

const TERMINAL_SIZE = { cols: int({ min: 1, max: 1000 }), rows: int({ min: 1, max: 1000 }) };

const TerminalRun = union([
	obj({ kind: lit("running") }),
	obj({ kind: lit("ended"), at: EpochMs, exitCode: union([int(), nul()]) }),
]);

const TerminalRow = obj({
	terminal: TerminalId,
	number: int({ min: 1 }),
	name: str(),
	location: Location,
	opener: Caller,
	openedAt: EpochMs,
	run: TerminalRun,
});

/** A terminal of a session, as its list shows it. */
export type TerminalRow = Static<typeof TerminalRow>;

const TerminalScreen = obj({ terminal: TerminalId, title: str(), reachable: bool(), outputAt: EpochMs });

export const TerminalName = str({ min: 1, max: 60, pattern: "^[^\\n\\r]+$" });

const Closed = union([obj({ kind: lit("closed") }), obj({ kind: lit("busy"), program: str() })]);

const ResizeBy = union([obj({ kind: lit("drive"), drive: int({ min: 1 }) }), obj({ kind: lit("fit") })]);

const COLOR = int({ min: 0, max: 0xffffff });

/** A session's terminals for a person in it. */
export const Terminals = terminalsPlugin.remote("terminals", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { terminals: listOf(TerminalRow), screens: listOf(TerminalScreen) },
	methods: {
		open: method(
			obj({
				at: obj({ machine: MachineId, folder: opt(TypedPath) }),
				name: opt(TerminalName),
				size: obj(TERMINAL_SIZE),
				scheme: opt(oneOf("light", "dark")),
			}),
			obj({ terminal: TerminalId }),
		),
		attach: method(obj({ terminal: TerminalId }), obj({ url: str() })),
		close: method(obj({ terminal: TerminalId, force: opt(bool()) }), Closed),
		rename: method(obj({ terminal: TerminalId, name: union([TerminalName, lit("")]) })),
		resize: method(obj({ terminal: TerminalId, ...TERMINAL_SIZE, by: ResizeBy })),
		theme: method(obj({ terminal: TerminalId, foreground: COLOR, background: COLOR })),
	},
});

const TIMEOUT = int({ min: 0, max: 120_000 });

const TerminalWait = union([
	obj({ until: lit("quiet"), quietMs: opt(int({ min: 50, max: 60_000 })), timeoutMs: TIMEOUT }),
	obj({ until: lit("exit"), timeoutMs: TIMEOUT }),
	obj({ until: lit("match"), pattern: str({ min: 1, max: 1000 }), ignoreCase: bool(), timeoutMs: TIMEOUT }),
]);

const WINDOW = {
	window: int({ min: 1 }),
	terminal: TerminalId,
	running: bool(),
	foreground: opt(str()),
	foregroundUnknown: opt(lit(true)),
	exitCode: opt(int()),
};

const ToolRead = obj({
	...WINDOW,
	output: str(),
	screen: bool(),
	skipped: int({ min: 0 }),
	waited: opt(oneOf("quiet", "exit", "match", "timeout", "closed")),
});

const OutputOffset = int({ min: 0 });

const CallKey = str({ min: 1, max: 200 });

const WindowTarget = union([
	obj({ kind: lit("window"), window: union([int({ min: 1 }), TerminalName]) }),
	obj({ kind: lit("terminal"), terminal: TerminalId }),
]);

const Keys = str({ max: 64 * 1024 });

/** The same terminals for the session's agents, from its worker. */
export const TerminalTools = terminalsPlugin.remote("terminal-tools", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {},
	methods: {
		list: method(
			obj({}),
			obj({ windows: arr(obj({ ...WINDOW, name: str(), location: Location, opener: oneOf("person", "agent") })) }),
		),
		open: method(
			obj({
				key: CallKey,
				location: LocationInput,
				name: opt(TerminalName),
				command: opt(Keys),
				wait: opt(TerminalWait),
			}),
			ToolRead,
		),
		send: method(
			obj({
				key: CallKey,
				target: WindowTarget,
				keys: arr(Keys),
				from: opt(OutputOffset),
				wait: opt(TerminalWait),
			}),
			ToolRead,
		),
		read: method(obj({ target: WindowTarget, from: opt(OutputOffset), wait: opt(TerminalWait) }), ToolRead),
		cursor: method(obj({ target: WindowTarget }), obj({ terminal: TerminalId, offset: OutputOffset })),
		capture: method(
			obj({ target: WindowTarget, scrollback: int({ min: 0, max: 100_000 }) }),
			obj({ ...WINDOW, output: str() }),
		),
		close: method(
			obj({ key: CallKey, target: WindowTarget }),
			obj({ window: int({ min: 1 }), terminal: TerminalId }),
		),
	},
});
