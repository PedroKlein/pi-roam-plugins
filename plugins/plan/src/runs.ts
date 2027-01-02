// The writes of a script that runs a plan: its parts, their rounds, and the reviews it waits at. Pure, as in edits.ts.
import { agentTool, invalid, type RequestId, type SessionId } from "@earendil-works/pi-roam/v1";
import {
	type Begin,
	type Edited,
	type Mark,
	type Part,
	type PartMark,
	PlanKind,
	type Step,
	type Who,
} from "../contract.ts";
import { found } from "./edits.ts";
import { failedParts, isClosed, isOpen, partsOf, stepsBefore, waitsFor } from "./steps.ts";

const PARTS_KEPT = 500;

export function begun(steps: Step[], begin: Omit<Begin, "source">, by: SessionId): Edited {
	const { step: id, part: name, of, agent, call, script, conversation } = begin;
	const step = found(steps, id);
	const parts = step.parts ?? [];

	if (parts.some((part) => part.call === call)) {
		return { steps, withdraw: [] };
	}

	if (step.yours) {
		throw invalid("args", `Step "${id}" is for a person. Wait for them with ${agentTool(PlanKind.name, "wait")}.`);
	}

	refuseEarly(step, steps);

	if (step.status === "doing" && step.by !== undefined && step.by.session !== by) {
		throw invalid("args", `Another session is on "${id}". Take a free step.`);
	}

	const round = step.round ?? 1;
	const same = parts.find((part) => part.round === round && part.name === name);

	if (same !== undefined && isOpen(same) && same.script === script) {
		throw invalid(
			"args",
			`This script already has a subagent on ${name === "" ? `"${id}"` : `part "${name}" of "${id}"`}. Give each its own \`part\`.`,
		);
	}

	const { note: _note, endedAt: _endedAt, ...kept } = step;
	const part: Part = { name, status: "todo", round, agent, call, script };
	const wanted = Math.max(of ?? 0, step.of ?? 0);

	return replaced(steps, {
		...kept,
		status: "doing",
		by: { session: by, conversation },
		startedAt: step.startedAt ?? Date.now(),
		...(wanted === 0 ? {} : { of: wanted }),
		parts: [...parts.filter((each) => each !== same), part].slice(-PARTS_KEPT),
	});
}

export function partMarked(steps: Step[], mark: PartMark): Edited {
	return written(steps, mark, mark.status === "done" || mark.status === "stuck");
}

function written(steps: Step[], { step: id, call, status, note }: PartMark, ends: boolean): Edited {
	const step = found(steps, id);
	const part = step.parts?.find((each) => each.call === call);

	if (part === undefined) {
		return { steps, withdraw: [] };
	}

	const now = Date.now();
	const { note: _note, ...rest } = part;

	const next: Part = {
		...rest,
		status,
		...(note === undefined || note === "" ? {} : { note }),
		...(status === "doing" ? { startedAt: part.startedAt ?? now } : {}),
		...(ends ? { endedAt: now } : {}),
	};

	const marked = { ...step, parts: step.parts?.map((each) => (each === part ? next : each)) ?? [] };

	return replaced(steps, step.status === "doing" || step.status === "stuck" ? followed(marked, now) : marked);
}

/** `step` as its parts stand: over once every part of its round is. */
function followed({ note: _note, ...step }: Step, now: number): Step {
	const parts = partsOf(step);

	if (parts.some(isOpen) || parts.length < (step.of ?? 0)) {
		return { ...step, status: "doing" };
	}

	const failed = failedParts(step);
	const [only] = parts;
	const whole = parts.length === 1 && only?.name === "" ? only.note : undefined;

	return failed.length === 0
		? { ...step, status: "done", endedAt: now, ...(whole === undefined ? {} : { note: whole }) }
		: {
				...step,
				status: "stuck",
				note: whole ?? `Failed: ${failed.map(({ name }) => name).join(", ")}`.slice(0, 2000),
			};
}

/** What the subagent on part `name` says of it; whatever it says, the script ends the part. */
export function partSaid(steps: Step[], { step: id, status, note }: Mark, name: string): Edited {
	const part = partsOf(found(steps, id)).find((each) => each.name === name && isOpen(each));

	if (part === undefined) {
		throw invalid("args", `No subagent is on part "${name}" of "${id}" now.`);
	}

	if (status === "todo" || status === "skipped") {
		throw invalid("args", "Say only `doing` or `stuck` of a part, with a note.");
	}

	// A part ends with its subagent's answer: a `done` before that is only its last note.
	const now = status === "done" ? "doing" : status;

	return written(steps, { step: id, call: part.call, status: now, ...(note === undefined ? {} : { note }) }, false);
}

/** `step` waits for a person with `request`, instead of the request before it. */
export function reviewed(steps: Step[], id: string, request: RequestId): Edited {
	const step = found(steps, id);

	if (isClosed(step) || step.request === request) {
		return { steps, withdraw: [] };
	}

	refuseEarly(step, steps);
	const { by: _by, note: _note, startedAt: _startedAt, ...kept } = step;

	return {
		...replaced(steps, { ...kept, status: "todo", yours: true, review: true, request }),
		withdraw: step.request === undefined ? [] : [step.request],
	};
}

/** The person wants the work before step `id` changed: each step it had parts in gets a new round. */
export function sentBack(steps: Step[], id: string, request: RequestId, text: string, by?: Who): Edited {
	const step = found(steps, id);

	if (step.request !== request) {
		return { steps, withdraw: [] };
	}

	const before = stepsBefore(step, steps);

	return {
		steps: steps.map((each) => {
			if (each === step) {
				const { request: _request, ...kept } = step;

				return { ...kept, sentBack: { text, at: Date.now(), ...(by === undefined ? {} : { by }) } };
			}

			if (!before.has(each) || partsOf(each).length === 0) {
				return each;
			}

			const { of: _of, ...kept } = each;

			return { ...kept, round: (each.round ?? 1) + 1 };
		}),
		withdraw: [],
	};
}

/** Refuses `step` while a step before it is open, and says which parts of that failed. */
export function refuseEarly(step: Step, steps: readonly Step[]): void {
	const waits = waitsFor(step, steps).map((each) => {
		const failed = failedParts(each).filter(({ name }) => name !== "");

		return failed.length === 0
			? `"${each.id}" (${each.status})`
			: `"${each.id}" (these parts failed: ${failed.map(({ name }) => name).join(", ")})`;
	});

	if (waits.length > 0) {
		throw invalid(
			"args",
			`Step "${step.id}" waits for ${waits.join(", ")}. Run what failed again, or skip that step, before this one.`,
		);
	}
}

function replaced(steps: Step[], next: Step): Edited {
	return { steps: steps.map((each) => (each.id === next.id ? next : each)), withdraw: [] };
}
