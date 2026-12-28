// Two of a person's pets in a talk: who says what now, and what they said last.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useEffect, useRef, useState } from "react";
import type { Banter, Owned } from "../contract.ts";
import { useBanter } from "./brain-here.ts";
import type { Pet } from "./pet.ts";
import { petOnPage } from "./room.ts";
import { anyOf } from "./routine.ts";

const LINE_MS = 4000;
/** The other one is still surprised. */
const GREETS_MS = 2500;
/** Between two talks a model writes that nobody asked for. */
const RARELY_MS = 10 * 60_000;
const PATIENCE_MS = 12_000;

interface Talk {
	/** The one that came, and the other, by id. */
	readonly pair: readonly [string, string];
	/** Whether the one that came stands on the right. */
	readonly isRight: boolean;
	/** None while they wait for what to say. */
	readonly lines: readonly Banter[];
}

/** A pet's part in a talk. */
export interface Part {
	readonly line: string | undefined;
	/** They began to speak. */
	readonly hasBegun: boolean;
	/** The other one is on its left. */
	readonly left: boolean;
}

export interface Meet {
	readonly pair: readonly [Owned, Owned];
	readonly memoryOf: (id: string) => readonly string[];
	/** They said all this to each other. */
	readonly onTalked: (talk: string) => void;
	readonly about: string | undefined;
	readonly scene: string;
	/** The person sent it. */
	readonly isTold: boolean;
	/** The session whose model may write it. */
	readonly thinksIn: WorkspaceId | undefined;
}

export function useTalking(): {
	readonly partOf: (id: string) => Part | undefined;
	readonly meet: (meet: Meet) => void;
	/** Ends the talk this pet is in. */
	readonly leave: (id: string) => void;
} {
	const banter = useBanter();
	const [talk, setTalk] = useState<Talk>();
	const askedAt = useRef(Number.NEGATIVE_INFINITY);

	useEffect(() => {
		if (talk === undefined || talk.lines.length === 0) {
			return undefined;
		}

		const timer = setTimeout(() => {
			const [, ...lines] = talk.lines;
			setTalk((now) => (now === talk ? speaking(talk, lines) : now));
		}, LINE_MS);

		return () => {
			clearTimeout(timer);
		};
	}, [talk]);

	const meet = async ({ pair, about, scene, isTold, thinksIn, memoryOf, onTalked }: Meet) => {
		// Both had the idea at once.
		if (!isTold && talk !== undefined) {
			return;
		}

		const [one, other] = pair;
		const waiting: Talk = { pair: [one.id, other.id], isRight: xOf(one.pet) > xOf(other.pet), lines: [] };
		const now = performance.now();
		const mayAsk = thinksIn !== undefined && (isTold || now - askedAt.current > RARELY_MS);
		setTalk(waiting);

		const greeting = pause(GREETS_MS);
		let written: readonly Banter[] | undefined;

		if (mayAsk) {
			askedAt.current = now;

			written = await Promise.race([
				banter(thinksIn, {
					pets: [
						{ pet: one.pet, memory: memoryOf(one.id) },
						{ pet: other.pet, memory: memoryOf(other.id) },
					],
					scene,
					...(about === undefined ? {} : { about }),
				}),
				pause(PATIENCE_MS),
			]);
		}

		await greeting;
		const lines = written === undefined || written.length === 0 ? smallTalk(one.pet, other.pet) : written;
		setTalk((before) => (before === waiting ? speaking(waiting, lines) : before));
		onTalked(lines.map(({ who, say }) => `${pair[who]?.pet.name ?? ""}: ${say}`).join(" / "));
	};

	return {
		partOf: (id) => {
			const at = talk?.pair.indexOf(id) ?? -1;

			if (talk === undefined || at === -1) {
				return undefined;
			}

			const [line] = talk.lines;

			return {
				line: line?.who === at ? line.say : undefined,
				hasBegun: line !== undefined,
				left: talk.isRight === (at === 0),
			};
		},
		meet: (one) => void meet(one),
		leave: (id) => {
			setTalk((now) => (now?.pair.includes(id) === true ? undefined : now));
		},
	};
}

/** What they say without a model: one of its own lines each. */
function smallTalk(one: Pet, other: Pet): readonly Banter[] {
	return [one, other].flatMap(({ says }, who) => {
		const say = anyOf(says?.calm);

		return say === undefined ? [] : [{ who, say }];
	});
}

/** `talk` with these lines to come; over without any. */
function speaking(talk: Talk, lines: readonly Banter[]): Talk | undefined {
	return lines.length === 0 ? undefined : { ...talk, lines };
}

function xOf({ name }: Pet): number {
	return Number(petOnPage(name)?.dataset["goalX"] ?? 0);
}

async function pause(ms: number): Promise<undefined> {
	return new Promise((give) => {
		setTimeout(give, ms);
	});
}
