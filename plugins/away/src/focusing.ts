// The ADHD plugin's focus, as an exact copy of what its contract declares. Without that plugin it reads as none.
import { arr, int, nul, obj, plugin, SessionId, type Static, str, union } from "@earendil-works/pi-roam/v1";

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

/** When a focus stops keeping others quiet, 0 without one. */
export function focusEnds(focus: Focus | null): number {
	return focus === null ? 0 : (focus.until ?? focus.since + LONGEST_MS);
}
