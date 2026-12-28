// The writes to a plan's steps, each a pure function of the steps before it. A refusal says what to do instead: an
// agent reads it.
import { invalid, type SessionId } from "@earendil-works/pi-roam/v1";
import type { Change, Edited, Mark, NewStep, Step, Who } from "../contract.ts";
import { isClosed, waitsFor } from "./steps.ts";

/** The people that steps name, by how the steps name them. */
type People = ReadonlyMap<string, Who>;

export function newSteps(added: readonly NewStep[], people: People, why?: string): Step[] {
	return added.map(({ yours, who, ...step }) => ({
		...step,
		...personOf({ yours: yours === true || step.review === true, who }, people),
		after: step.after ?? [],
		status: "todo",
		comments: [],
		...(why === undefined ? {} : { changed: why }),
	}));
}

/** Whose step it is, as asked for: naming someone makes it theirs. */
function personOf({ yours = false, who }: Pick<NewStep, "yours" | "who">, people: People): Pick<Step, "yours" | "who"> {
	const person = who === undefined ? undefined : people.get(who);

	return person === undefined ? { yours } : { yours: true, who: person };
}

/** Refuses steps that share an id, wait for one that isn't there, or wait for each other. */
export function checked(steps: Step[]): Step[] {
	const ids = new Set(steps.map(({ id }) => id));

	if (ids.size < steps.length) {
		throw invalid("args", "Two steps have the same id. Give each its own.");
	}

	for (const { id, after } of steps) {
		const missing = after.find((each) => !ids.has(each));

		if (missing !== undefined) {
			throw invalid("args", `Step "${id}" comes after "${missing}", which isn't in the plan.`);
		}
	}

	let left = steps;

	for (;;) {
		const waiting = new Set(left.map(({ id }) => id));
		const next = left.filter(({ after }) => after.some((id) => waiting.has(id)));

		if (next.length === 0) {
			return steps;
		}

		if (next.length === left.length) {
			throw invalid("args", `These steps wait for each other: ${next.map(({ id }) => id).join(", ")}.`);
		}

		left = next;
	}
}

export function marked(
	steps: Step[],
	{ step: id, status, note, conversation }: Mark,
	by: SessionId | null,
	doneBy?: Who,
): Edited {
	const step = found(steps, id);

	if (by !== null && note === undefined && (status === "stuck" || status === "skipped")) {
		throw invalid("args", `Say in \`note\` why "${id}" is ${status}.`);
	}

	// What a person closed stays as they said it: an agent's note would show as theirs.
	if (by !== null && status === "done" && step.status === "done" && step.doneBy !== undefined) {
		return { steps, withdraw: [] };
	}

	if (status === "doing") {
		const open = waitsFor(step, steps).map((each) => each.id);

		if (open.length > 0) {
			throw invalid(
				"args",
				`Step "${id}" waits for ${open.join(", ")}. Finish or skip that first, or change \`after\`.`,
			);
		}

		if (step.status === "doing" && step.by !== undefined && by !== null && step.by.session !== by) {
			throw invalid("args", `Another session is on "${id}". Take a free step.`);
		}
	}

	const now = Date.now();
	const { note: _note, by: before, startedAt, endedAt: _endedAt, doneBy: _doneBy, request, ...kept } = step;
	const closes = status === "done" || status === "skipped";
	const taken = by !== null && conversation !== undefined ? { session: by, conversation } : before;
	const again = status === "todo";
	const started = startedAt ?? (status === "doing" ? now : undefined);

	const next: Step = {
		...kept,
		status,
		...(note === undefined || note === "" ? {} : { note }),
		...(again || taken === undefined ? {} : { by: taken }),
		...(again || started === undefined ? {} : { startedAt: started }),
		...(closes ? { endedAt: now } : {}),
		...(again || request === undefined ? {} : { request }),
		...(again || doneBy === undefined ? {} : { doneBy }),
	};

	return {
		steps: steps.map((each) => (each.id === id ? next : each)),
		withdraw: (closes || again) && request !== undefined ? [request] : [],
	};
}

export function changed(
	steps: Step[],
	{ why, add = [], edit = [], skip = [] }: Change,
	by: SessionId | null,
	people: People,
): Edited {
	if (add.length + edit.length + skip.length === 0) {
		throw invalid("args", "Nothing to change: give `add`, `edit` or `skip`.");
	}

	const edits = new Map(edit.map((each) => [each.id, each]));

	for (const id of edits.keys()) {
		if (isClosed(found(steps, id))) {
			throw invalid("args", `Step "${id}" is closed. Add a new step instead.`);
		}
	}

	const reason = why === undefined || why === "" ? {} : { changed: why };

	const withdraw: Edited["withdraw"] = [];

	const edited = steps.map((step): Step => {
		const change = edits.get(step.id);

		if (change === undefined) {
			return step;
		}

		const { yours, who, ...rest } = change;

		if (yours === undefined && who === undefined && rest.review === undefined) {
			return { ...step, ...rest, ...reason };
		}

		// It is asked for anew, so the question to whoever had it goes.
		const { who: before, request, ...kept } = step;

		const person =
			yours === undefined && who === undefined
				? { yours: rest.review === true || step.yours, ...(before === undefined ? {} : { who: before }) }
				: personOf({ yours, who }, people);

		if (request !== undefined) {
			withdraw.push(request);
		}

		return { ...kept, ...rest, ...person, ...reason };
	});

	let result: Edited = { steps: checked([...edited, ...newSteps(add, people, reason.changed)]), withdraw };

	for (const step of skip) {
		const next = marked(result.steps, { step, status: "skipped", ...(why === undefined ? {} : { note: why }) }, by);
		result = { steps: next.steps, withdraw: [...result.withdraw, ...next.withdraw] };
	}

	return result;
}

export function commented(steps: Step[], id: string, text: string, by?: Who): Step[] {
	const step = found(steps, id);

	return steps.map((each) =>
		each === step
			? { ...step, comments: [...step.comments, { text, at: Date.now(), ...(by === undefined ? {} : { by }) }] }
			: each,
	);
}

export function found(steps: readonly Step[], id: string): Step {
	const step = steps.find((each) => each.id === id);

	if (step === undefined) {
		throw invalid("args", `The plan has no step "${id}". Its steps: ${steps.map((each) => each.id).join(", ")}.`);
	}

	return step;
}
