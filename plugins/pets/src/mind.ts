// What a pet feels like doing next. Everything a pet decides by itself is decided here, from what it needs, what it is
// like and what it senses.
import type { Nature } from "./pet.ts";

/** Each from 0 to 1. */
export interface Needs {
	readonly energy: number;
	readonly curiosity: number;
	readonly company: number;
}

export interface Senses {
	/** Somebody it looks after works. */
	readonly isWorking: boolean;
	/** The person writes at this moment. */
	readonly isTyping: boolean;
	readonly isNight: boolean;
	readonly mayWalk: boolean;
	/** Along what it climbed. */
	readonly mayPace: boolean;
	readonly mayClimb: boolean;
	/** Sits on something, away from its own ground. */
	readonly isUp: boolean;
	/** Another pet it could walk to. */
	readonly hasCompany: boolean;
	/** Has something new to tell. */
	readonly hasNews: boolean;
}

export type Urge =
	| "idle"
	| "look"
	| "stroll"
	| "explore"
	| "return"
	| "read"
	| "play"
	| "sit"
	| "nap"
	| "talk"
	| "visit"
	| "work";

/** How it starts its day. */
export const RESTED: Needs = { energy: 0.9, curiosity: 0.6, company: 0.4 };

const TOLL: Record<Urge, Needs> = {
	idle: { energy: 0.02, curiosity: 0.08, company: 0.05 },
	look: { energy: 0, curiosity: -0.05, company: 0.05 },
	stroll: { energy: -0.05, curiosity: -0.1, company: 0.04 },
	explore: { energy: -0.12, curiosity: -0.6, company: 0.06 },
	return: { energy: -0.08, curiosity: -0.1, company: 0.04 },
	read: { energy: 0.02, curiosity: -0.2, company: 0.05 },
	play: { energy: -0.15, curiosity: 0.05, company: 0.05 },
	sit: { energy: 0.12, curiosity: 0.08, company: 0.05 },
	nap: { energy: 0.7, curiosity: 0.3, company: 0.1 },
	talk: { energy: 0, curiosity: 0, company: -0.7 },
	visit: { energy: -0.08, curiosity: -0.1, company: -0.9 },
	work: { energy: -0.08, curiosity: -0.05, company: 0.06 },
};

/** What it does next: the stronger an urge, the likelier. `chance` is from 0 to 1. */
export function urgeOf(needs: Needs, nature: Nature, senses: Senses, last: Urge, chance: number): Urge {
	const urges = Object.entries(urgesOf(needs, nature, senses)) as readonly (readonly [Urge, number])[];
	const open = urges.filter(([urge, weight]) => weight > 0 && (urge !== last || urge === "idle"));
	let left = chance * open.reduce((sum, [, weight]) => sum + weight, 0);

	return (
		open.find(([, weight]) => {
			left -= weight;

			return left < 0;
		})?.[0] ?? "idle"
	);
}

/** What it needs after it did something. */
export function needsAfter(needs: Needs, urge: Urge): Needs {
	const toll = TOLL[urge];

	return {
		energy: within(needs.energy + toll.energy),
		curiosity: within(needs.curiosity + toll.curiosity),
		company: within(needs.company + toll.company),
	};
}

function urgesOf(needs: Needs, nature: Nature, senses: Senses): Record<Urge, number> {
	const { energy, curiosity, company } = needs;
	const { isWorking, isTyping, isNight, mayWalk, mayPace, mayClimb, isUp, hasCompany, hasNews } = senses;
	const trait = (name: keyof Nature) => (nature[name] ?? 5) / 5;
	const calm = isTyping ? 0.2 : 1;
	const tired = 1 - energy;

	return {
		idle: 3,
		look: 1.5,
		stroll: mayWalk || mayPace ? (1 + 4 * curiosity) * trait("lively") * energy * calm : 0,
		explore: mayClimb ? 8 * curiosity ** 2 * trait("curious") * energy * calm : 0,
		return: isUp && mayWalk ? 1 + 3 * tired : 0,
		read: trait("curious"),
		play: 2.5 * energy * trait("lively") * calm,
		sit: 1 + 2 * tired,
		nap: 10 * tired ** 3 * trait("sleepy") * (isNight ? 2 : 1),
		talk: isTyping ? 0 : (company + (hasNews ? 2 : 0)) * trait("friendly"),
		visit: hasCompany && mayWalk && !isTyping ? 3 * company * trait("friendly") * energy : 0,
		work: isWorking ? 8 : 0,
	};
}

function within(value: number): number {
	return Math.min(1, Math.max(0, value));
}
