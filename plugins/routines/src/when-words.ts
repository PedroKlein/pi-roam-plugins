// A schedule in words, the same for a person and an agent.
import type { Day, When } from "../contract.ts";

export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const NAMES: Record<Day, string> = {
	mon: "Monday",
	tue: "Tuesday",
	wed: "Wednesday",
	thu: "Thursday",
	fri: "Friday",
	sat: "Saturday",
	sun: "Sunday",
};

const WEEKDAYS = "mon,tue,wed,thu,fri";
const WEEKEND = "sat,sun";

/** `when` in words. */
export function whenWords(when: When): string {
	switch (when.kind) {
		case "every":
			return when.minutes % 60 === 0 ? every(when.minutes / 60, "hour") : every(when.minutes, "minute");
		case "once":
			return `Once, ${dateWords(when.date)} at ${when.at}`;
		case "weekly":
			return `${daysWords(when.days)} at ${when.at}`;
		case "monthly":
			return `Day ${String(when.day)} of the month at ${when.at}`;
	}
}

const every = (count: number, unit: string): string =>
	count === 1 ? `Every ${unit}` : `Every ${String(count)} ${unit}s`;

function daysWords(days: readonly Day[]): string {
	const sorted = DAYS.filter((day) => days.includes(day));

	if (sorted.length === DAYS.length) {
		return "Every day";
	}

	if (sorted.join() === WEEKDAYS) {
		return "Weekdays";
	}

	if (sorted.join() === WEEKEND) {
		return "Weekends";
	}

	return new Intl.ListFormat("en").format(sorted.map((day) => `${NAMES[day]}s`));
}

const dateWords = (date: string): string =>
	new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
