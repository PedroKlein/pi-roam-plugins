// The changes a person makes to a place's rules, for the server and for a form not saved yet.
import type { GuardSettings } from "../contract.ts";
import type { Action } from "./rules.ts";

export const withAction = (settings: GuardSettings, rule: string, action: Action): GuardSettings =>
	settings.custom.some(({ id }) => id === rule)
		? { ...settings, custom: settings.custom.map((row) => (row.id === rule ? { ...row, action } : row)) }
		: { ...settings, actions: [...settings.actions.filter((row) => row.rule !== rule), { rule, action }] };

export const withRule = (settings: GuardSettings, id: string, name: string, pattern: string): GuardSettings => ({
	...settings,
	custom: [...settings.custom, { id, name, pattern, action: "ask" }],
});

export const withoutRule = (settings: GuardSettings, rule: string): GuardSettings => ({
	...settings,
	custom: settings.custom.filter(({ id }) => id !== rule),
});
