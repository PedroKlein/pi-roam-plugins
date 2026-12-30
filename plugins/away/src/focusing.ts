// The ADHD plugin's focus and what paces it, as exact copies of what its contract declares. Without that plugin they read
// as none.
import { arr, bool, int, nul, obj, plugin, SessionId, type Static, str, union } from "@earendil-works/pi-roam/v1";

/** After this long a focus without an end counts as forgotten. */
const LONGEST_MS = 8 * 3_600_000;

const Time = int({ min: 0 });

const Focus = obj({
	todo: str({ min: 1, max: 100 }),
	sessions: arr(SessionId, { max: 20 }),
	since: Time,
	until: union([Time, nul()]),
});

type Focus = Static<typeof Focus>;

export const Focusing = plugin("pedroklein.adhd").preference<Focus | null>("focusing", {
	version: 1,
	schema: union([Focus, nul()]),
	default: null,
});

const Pomodoro = obj({
	focusedAt: Time,
	work: int({ min: 1, max: 180 }),
	rest: int({ min: 1, max: 60 }),
	round: int({ min: 1, max: 4 }),
	isBreak: bool(),
	since: Time,
	until: Time,
});

type Pomodoro = Static<typeof Pomodoro>;

export const Pacing = plugin("pedroklein.adhd").preference<Pomodoro | null>("pomodoro", {
	version: 1,
	schema: union([Pomodoro, nul()]),
	default: null,
});

/** When the break the person takes from a focus is over, 0 without one. */
export function breakEnds(focus: Focus | null, pomodoro: Pomodoro | null): number {
	return pomodoro?.isBreak === true && pomodoro.focusedAt === focus?.since ? pomodoro.until : 0;
}

/** When a focus stops keeping others quiet, 0 without one. */
export function focusEnds(focus: Focus | null): number {
	return focus === null ? 0 : (focus.until ?? focus.since + LONGEST_MS);
}
