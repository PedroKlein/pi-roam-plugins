// What a person set for each pet, and how that pet behaves with it and with what holds for all.
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect, useState } from "react";
import {
	Failed,
	Finished,
	Free,
	type FreeTime,
	type HowBig,
	type Language,
	Questions,
	type Setup,
	Setups,
	Size,
	type Talks,
	Thinks,
	type Way,
} from "../contract.ts";
import { type PerPet, usePerPet } from "./per-pet.ts";
import { isQuietAt } from "./quiet.ts";

const MINUTE_MS = 60_000;
const TICK_MS = 5000;

const MUSE_MS: Record<Talks, number | undefined> = {
	silent: undefined,
	sometimes: 6 * MINUTE_MS,
	often: 2 * MINUTE_MS,
};

export interface Behaviour {
	readonly questions: Way;
	readonly finished: Way;
	readonly failed: Way;
	readonly free: FreeTime;
	readonly size: HowBig;
	/** Says nothing by itself. */
	readonly isSilent: boolean;
	/** Between two remarks of a model about the work; none without. */
	readonly musesEvery: number | undefined;
	/** It is in its quiet hours, and nobody woke it. */
	readonly isQuiet: boolean;
	readonly model: ModelChoice | undefined;
	readonly language: Language | undefined;
}

export function useSetups(): PerPet<Setup> {
	return usePerPet<Setup>(
		Setups,
		(pet) => ({ pet }),
		(setup) => Object.entries<unknown>(setup).every(([key, value]) => key === "pet" || value === undefined),
	);
}

/** How a pet that somebody set up so behaves now. */
export function useBehaviour(): (setup: Setup) => Behaviour {
	const [questions] = usePreference(Questions);
	const [finished] = usePreference(Finished);
	const [failed] = usePreference(Failed);
	const [free] = usePreference(Free);
	const [size] = usePreference(Size);
	const [thinks] = usePreference(Thinks);
	const now = useMinute();

	return (setup) => {
		const { talks = thinks ? "sometimes" : undefined, quiet, awakeUntil = 0 } = setup;

		return {
			questions: setup.questions ?? questions,
			finished: setup.finished ?? finished,
			failed: setup.failed ?? failed,
			free: setup.free ?? free,
			size: setup.size ?? size,
			isSilent: talks === "silent",
			musesEvery: talks === undefined ? undefined : MUSE_MS[talks],
			isQuiet: quiet !== undefined && now >= awakeUntil && isQuietAt(quiet, now),
			model: setup.model,
			language: setup.language,
		};
	};
}

/** The minute it is. */
function useMinute(): number {
	const [now, setNow] = useState(minuteNow);

	useEffect(() => {
		const timer = setInterval(() => {
			setNow(minuteNow());
		}, TICK_MS);

		return () => {
			clearInterval(timer);
		};
	}, []);

	return now;
}

function minuteNow(): number {
	return Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS;
}
