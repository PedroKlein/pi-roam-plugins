// What a session is allowed for a while, and the count of a rule's answers.
import { type EpochMs, NO_TIME, type PersonId, type SessionId } from "@earendil-works/pi-roam/v1";
import type { Pass, Tally } from "../contract.ts";

export interface Answered {
	readonly session: SessionId;
	readonly rules: readonly Pick<Pass, "rule" | "name">[];
	readonly by: string;
	readonly person?: PersonId | undefined;
	readonly at: EpochMs;
}

const lasts = ({ until }: Pass, now: EpochMs): boolean => until === NO_TIME || until > now;

/** `passes` with each rule of an answer allowed until `until`, those that ended left out. */
export function withPasses(
	passes: readonly Pass[],
	{ session, rules, by, person, at }: Answered,
	until: EpochMs,
): Pass[] {
	const given = new Set(rules.map(({ rule }) => rule));
	const others = passes.filter((pass) => lasts(pass, at) && !(pass.session === session && given.has(pass.rule)));

	return [
		...others,
		...rules.map(({ rule, name }) => ({
			session,
			rule,
			name,
			by,
			...(person !== undefined && { person }),
			until,
		})),
	];
}

/** What `session` is allowed at `now`. */
export const passesOf = (passes: readonly Pass[], session: SessionId, now: EpochMs): Pass[] =>
	passes.filter((pass) => pass.session === session && lasts(pass, now));

export const monthOf = (at: EpochMs): string => new Date(at).toISOString().slice(0, 7);

/** `tallies` of `month` alone, with one more answer for each of `rules`. */
export function tallied(tallies: readonly Tally[], rules: Answered["rules"], month: string, allowed: boolean): Tally[] {
	const now = tallies.filter((row) => row.month === month);

	const counted = rules.map(({ rule }) => {
		const row = now.find((each) => each.rule === rule) ?? { rule, month, asked: 0, allowed: 0 };

		return { ...row, asked: row.asked + 1, allowed: row.allowed + (allowed ? 1 : 0) };
	});

	return [...now.filter(({ rule }) => !rules.some((each) => each.rule === rule)), ...counted];
}
