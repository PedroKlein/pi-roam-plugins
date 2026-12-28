// What the facets share: the owner's settings, the session's mute mark, what the server says of the Mac, and what each
// page says of itself.
import {
	bool,
	int,
	nul,
	obj,
	oneOf,
	type RequestId,
	Server,
	type Static,
	str,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { awayPlugin } from "./plugin.ts";

const Time = int({ min: 0 });

/** The time that stands for "until I stop it". */
export const FOREVER = Number.MAX_SAFE_INTEGER;

/** Whether an open request alerts. */
export const AskAlerts = awayPlugin.preference<boolean>("ask-alerts", { version: 1, schema: bool(), default: true });

/** Which ended runs alert: all, those over a minute, or none. */
export const RunAlerts = awayPlugin.preference<"all" | "long" | "none">("run-alerts", {
	version: 1,
	schema: oneOf("all", "long", "none"),
	default: "long",
});

/** Whether an alert shows the question or the answer, not only the session's name. */
export const AlertText = awayPlugin.preference<boolean>("alert-text", { version: 1, schema: bool(), default: true });

/** Until when no alert shows; 0: not paused. */
export const PausedUntil = awayPlugin.preference<number>("paused-until", { version: 1, schema: Time, default: 0 });

/** Whether working agents keep the Mac awake. */
export const AwakeWhile = awayPlugin.preference<"working" | "never">("awake-while", {
	version: 1,
	schema: oneOf("working", "never"),
	default: "working",
});

/** Until when the Mac stays awake whatever the agents do; 0: no such time, `FOREVER`: until stopped. */
export const AwakeUntil = awayPlugin.preference<number>("awake-until", { version: 1, schema: Time, default: 0 });

/** The battery charge, in percent, at which the Mac may sleep again; 0: never on battery's account. */
export const BatteryFloor = awayPlugin.preference<number>("battery-floor", {
	version: 1,
	schema: int({ min: 0, max: 100 }),
	default: 20,
});

export const PREFERENCES = [
	AskAlerts,
	RunAlerts,
	AlertText,
	PausedUntil,
	AwakeWhile,
	AwakeUntil,
	BatteryFloor,
] as const;

/** A session the person wants no alerts from. */
export const Muted = awayPlugin.mark("muted", bool(), false);

/** Every session, the last touched first: what runs, what ended, and the person's marks on it. */
export const Sessions = awayPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

export const Awake = obj({
	state: oneOf("awake", "may-sleep", "low-battery", "unavailable"),
	working: int({ min: 0 }),
});

/** Whether the Mac is held awake, and how many sessions work. */
export type Awake = Static<typeof Awake>;

export const AlertsState = oneOf("starting", "ready", "denied", "unavailable");

/** Whether this machine can show alerts: `denied` in its notification settings, `unavailable` without the helper. */
export type AlertsState = Static<typeof AlertsState>;

/** What an alert is about, and where a click on it leads: a session, or its open request in the Inbox. */
const Place = obj({ session: WorkspaceId, request: union([str<RequestId>(), nul()]) });

export type Place = Static<typeof Place>;

export const Opened = obj({ place: Place, at: Time });

/** The alert opened last, and when. */
export type Opened = Static<typeof Opened>;

/** What the owner's pages show of the Mac. */
export const Away = awayPlugin.remote("away", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { awake: Awake, alerts: AlertsState, opened: union([Opened, nul()]) },
});

/** Held by a page while its window has the focus: `at` is the session's id, `INBOX`, or empty elsewhere. */
export const Looking = awayPlugin.remote(
	"looking",
	{ version: 1, params: { at: str({ max: 200 }) }, hostAddress: () => Server(), admission: obj({}), state: {} },
	{ linger: false },
);

export const INBOX = "inbox";
