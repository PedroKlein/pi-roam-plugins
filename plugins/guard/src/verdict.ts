// What happens to a command under a place's rules.
import type { GuardSettings } from "../contract.ts";
import { type Action, DEFAULT_ACTIONS, findIn, isSecret, type Range, RULE_NAMES } from "./rules.ts";

export interface Finding {
	readonly rule: string;
	readonly ranges: readonly Range[];
}

/** The verdict, and the findings that made it. */
export interface Verdict {
	readonly action: "allow" | "ask" | "block";
	readonly findings: readonly Finding[];
}

/** What rule `rule` does under `settings`; `off` for one that is gone. */
export function actionOf({ actions, custom }: GuardSettings, rule: string): Action {
	return (
		custom.find(({ id }) => id === rule)?.action ??
		actions.find((row) => row.rule === rule)?.action ??
		(DEFAULT_ACTIONS as Readonly<Record<string, Action | undefined>>)[rule] ??
		"off"
	);
}

export const nameOf = ({ custom }: GuardSettings, rule: string): string =>
	custom.find(({ id }) => id === rule)?.name ??
	(RULE_NAMES as Readonly<Record<string, string | undefined>>)[rule] ??
	rule;

function verdictOn(findings: readonly Finding[], settings: GuardSettings, passed: ReadonlySet<string>): Verdict {
	const doing = (action: Action): Finding[] => findings.filter(({ rule }) => actionOf(settings, rule) === action);
	const blocked = doing("block");
	const asked = doing("ask").filter(({ rule }) => !passed.has(rule));

	if (blocked.length > 0) {
		return { action: "block", findings: blocked };
	}

	return asked.length > 0 ? { action: "ask", findings: asked } : { action: "allow", findings: [] };
}

const NONE: ReadonlySet<string> = new Set();

/** The verdict on `command`, the rules in `passed` allowed for now. */
export function commandVerdict(command: string, settings: GuardSettings, passed = NONE): Verdict {
	const findings = [...findIn(command, settings.custom)].map(([rule, ranges]) => ({ rule, ranges }));

	return verdictOn(findings, settings, passed);
}

/** The verdict on opening the file at `path`. */
export function fileVerdict(path: string, settings: GuardSettings, passed = NONE): Verdict {
	const ranges = [{ start: 0, end: path.length }];

	return verdictOn(isSecret(path) ? [{ rule: "secretFiles", ranges }] : [], settings, passed);
}
