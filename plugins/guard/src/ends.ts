// When what a session is allowed ends: the choices Pi Roam gives for an agent's Admin, in its order.
import { type EpochMs, epochNow, epochPlus, NO_TIME } from "@earendil-works/pi-roam/v1";

const MINUTE = 60_000;

const SPANS = {
	endHour: 60 * MINUTE,
	endTakeBack: undefined,
	endMinutes: 15 * MINUTE,
	endHours: 4 * 60 * MINUTE,
	endDay: 24 * 60 * MINUTE,
	endWeek: 7 * 24 * 60 * MINUTE,
} as const;

export type End = keyof typeof SPANS;

export const ENDS = Object.keys(SPANS) as readonly End[];

export function untilOf(end: End): EpochMs {
	const span = SPANS[end];

	return span === undefined ? NO_TIME : epochPlus(epochNow(), span);
}
