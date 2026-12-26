// The writes to a plan's steps, each a pure function of the steps before it. A refusal says what to do instead: an
// agent reads it.
import { invalid, type SessionId } from "@earendil-works/pi-roam/v1";
import type { Change, Edited, Mark, NewStep, Step } from "../contract.ts";
import { isClosed, waitsFor } from "./steps.ts";

export function newSteps(added: readonly NewStep[], why?: string): Step[] {
	return added.map((step) => ({
		...step,
		after: step.after ?? [],
		yours: step.yours ?? false,
		status: "todo",
		comments: [],
		...(why === undefined ? {} : { changed: why }),
	}));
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

export function marked(steps: Step[], { step: id, status, note, conversation }: Mark, by: SessionId | null): Edited {
	const step = found(steps, id);

	if (by !== null && note === undefined && (status === "stuck" || status === "skipped")) {
		throw invalid("args", `Say in \`note\` why "${id}" is ${status}.`);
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
	const { note: _note, by: before, startedAt, endedAt: _endedAt, request, ...kept } = step;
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
	};

	return {
		steps: steps.map((each) => (each.id === id ? next : each)),
		withdraw: (closes || again) && request !== undefined ? [request] : [],
	};
}

export function changed(steps: Step[], { why, add = [], edit = [], skip = [] }: Change, by: SessionId | null): Edited {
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

	const edited = steps.map((step) => {
		const change = edits.get(step.id);

		return change === undefined ? step : { ...step, ...change, ...reason };
	});

	let result: Edited = { steps: checked([...edited, ...newSteps(add, reason.changed)]), withdraw: [] };

	for (const step of skip) {
		const next = marked(result.steps, { step, status: "skipped", ...(why === undefined ? {} : { note: why }) }, by);
		result = { steps: next.steps, withdraw: [...result.withdraw, ...next.withdraw] };
	}

	return result;
}

export function commented(steps: Step[], id: string, text: string): Step[] {
	const step = found(steps, id);

	return steps.map((each) =>
		each === step ? { ...step, comments: [...step.comments, { text, at: Date.now() }] } : each,
	);
}

export function found(steps: readonly Step[], id: string): Step {
	const step = steps.find((each) => each.id === id);

	if (step === undefined) {
		throw invalid("args", `The plan has no step "${id}". Its steps: ${steps.map((each) => each.id).join(", ")}.`);
	}

	return step;
}
