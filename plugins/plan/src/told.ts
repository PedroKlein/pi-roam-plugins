// What a plan tool's call did, as its card in the conversation shows it. Small: a settled script keeps at most 1,024
// characters of it.
import { arr, bool, int, lit, obj, opt, type Static, str, union } from "@earendil-works/pi-roam/v1";
import { type Change, PlanId, type Step, StepId, StepStatus } from "../contract.ts";

const Names = obj({ first: arr(str()), more: int() });

export const Told = union([
	obj({ kind: lit("made"), plan: PlanId, steps: int(), yours: int() }),
	obj({
		kind: lit("step"),
		plan: PlanId,
		step: StepId,
		title: str(),
		status: StepStatus,
		fresh: bool(),
		finished: bool(),
	}),
	obj({ kind: lit("changed"), plan: PlanId, added: Names, edited: Names, skipped: Names, why: opt(str()) }),
]);

/** What a call did to a plan. */
export type Told = Static<typeof Told>;

const NAMES_SHOWN = 3;
const NAME_MAX = 60;
const WHY_MAX = 240;

export function tellChange(
	plan: PlanId,
	{ why, add = [], edit = [], skip = [] }: Change,
	steps: readonly Step[],
): Told {
	const named = (ids: readonly string[]) => ({
		first: ids.slice(0, NAMES_SHOWN).map((id) => cut(steps.find((step) => step.id === id)?.title ?? id, NAME_MAX)),
		more: Math.max(0, ids.length - NAMES_SHOWN),
	});

	return {
		kind: "changed",
		plan,
		added: named(add.map(({ id }) => id)),
		edited: named(edit.map(({ id }) => id)),
		skipped: named(skip),
		...(why === undefined ? {} : { why: cut(why, WHY_MAX) }),
	};
}

function cut(text: string, max: number): string {
	return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
