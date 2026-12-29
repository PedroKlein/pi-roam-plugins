// A pet that stands on its settings page, and does a trick there once.
import { type ReactNode, useEffect, useEffectEvent, useState } from "react";
import type { Mood, Pet, Trick } from "./pet.ts";
import { Posed } from "./posed.tsx";

const SCALE = 3;

export function Stage(props: {
	readonly pet: Pet;
	/** What it does otherwise. */
	readonly mood: Mood;
	readonly trick: Trick | undefined;
	readonly onEnd: () => void;
}): ReactNode {
	const { pet, mood, trick, onEnd } = props;
	const [at, setAt] = useState(0);
	const steps = trick === undefined ? [] : Array.from({ length: trick.times ?? 1 }, () => trick.steps).flat();
	const step = steps[at];
	const end = useEffectEvent(onEnd);

	useEffect(() => {
		if (step === undefined) {
			return undefined;
		}

		const timer = setTimeout(() => {
			if (at + 1 < steps.length) {
				setAt(at + 1);
			} else {
				end();
			}
		}, step.ms);

		return () => {
			clearTimeout(timer);
		};
	}, [at, step, steps.length]);

	const shown = {
		mood: step === undefined ? mood : (step.mood ?? "calm"),
		left: step?.left ?? false,
		isClimbing: false,
	};

	return <Posed pet={pet} scale={SCALE} shown={shown} step={step} trick={trick} />;
}
