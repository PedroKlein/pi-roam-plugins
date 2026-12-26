// The changes a person makes to a place's rules, for the server and for a form not saved yet.
import type { GuardSettings } from "../contract.ts";
import type { Action } from "./rules.ts";

export const withAction = ({ actions, custom }: GuardSettings, rule: string, action: Action): GuardSettings =>
	custom.some(({ id }) => id === rule)
		? { actions, custom: custom.map((row) => (row.id === rule ? { ...row, action } : row)) }
		: { actions: [...actions.filter((row) => row.rule !== rule), { rule, action }], custom };

export const withRule = (
	{ actions, custom }: GuardSettings,
	id: string,
	name: string,
	pattern: string,
): GuardSettings => ({
	actions,
	custom: [...custom, { id, name, pattern, action: "ask" }],
});

export const withoutRule = ({ actions, custom }: GuardSettings, rule: string): GuardSettings => ({
	actions,
	custom: custom.filter(({ id }) => id !== rule),
});
