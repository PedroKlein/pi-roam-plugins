/// <reference lib="esnext.temporal" />
// When a schedule comes round, on the clock of its time zone. Server only: Safari has no Temporal.
import type { When } from "../contract.ts";
import { DAYS } from "./when-words.ts";

const MINUTE = 60_000;

/** The first time after `after` that `when` comes round, or nothing when it never does again. */
export function nextAfter(when: When, zone: string, after: number): number | undefined {
	switch (when.kind) {
		case "every": {
			const step = when.minutes * MINUTE;

			return (Math.floor(after / step) + 1) * step;
		}

		case "once": {
			const at = Temporal.PlainDateTime.from(`${when.date}T${when.at}`).toZonedDateTime(zone).epochMilliseconds;

			return at > after ? at : undefined;
		}

		case "weekly":
			return nextDay(zone, after, when.at, ({ dayOfWeek }) =>
				when.days.some((day) => DAYS.indexOf(day) === dayOfWeek - 1),
			);
		case "monthly":
			return nextDay(zone, after, when.at, ({ day, daysInMonth }) => day === Math.min(when.day, daysInMonth));
	}
}

function nextDay(
	zone: string,
	after: number,
	at: string,
	fits: (day: Temporal.PlainDate) => boolean,
): number | undefined {
	const today = Temporal.Instant.fromEpochMilliseconds(after).toZonedDateTimeISO(zone).toPlainDate();

	for (let days = 0; days <= 62; days++) {
		const day = today.add({ days });
		const time = day.toZonedDateTime({ timeZone: zone, plainTime: at }).epochMilliseconds;

		if (time > after && fits(day)) {
			return time;
		}
	}

	return undefined;
}

/** The time zone of this machine. */
export const localZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What is wrong with `when` in `zone`, in words, or nothing. */
export function whenProblem(when: When, zone: string): string | undefined {
	try {
		nextAfter(when, zone, 0);

		return undefined;
	} catch {
		return when.kind === "once" ? `${when.date} is no date, or ${zone} no time zone.` : `${zone} is no time zone.`;
	}
}
