// Which tools a routine's runs may call.
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { Level, Run, Setup } from "../contract.ts";
import { bannedBy } from "./bans.ts";

/** What every run has: code mode, the docs, a question to a person, and this plugin's own tools but the wake-ups, as a run ends by itself. */
const ALWAYS = [
	"codemode",
	"pi__docs__*",
	"pi__things__workspace__ask",
	"pedroklein__routines__rules__*",
	"pedroklein__routines__desk__*",
];

const LEVELS: Record<Setup["level"], readonly string[]> = {
	read: ["read"],
	edit: ["read", "write", "edit"],
	commands: ["read", "write", "edit", "bash"],
};

const matches = (pattern: string, name: string): boolean =>
	pattern.endsWith("*") ? name.startsWith(pattern.slice(0, -1)) : name === pattern;

/** What `session` may do when it is a step that says so itself. */
export const levelIn = (runs: readonly Run[], session: SessionId): Level | undefined =>
	runs.flatMap(({ sessions = [] }) => sessions).find((each) => each.session === session)?.level;

/** Why a run may not make this call, or nothing when it may. */
export function refusalOf(setup: Setup, name: string, args: { readonly command?: unknown }): string | undefined {
	const allowed = [...ALWAYS, ...LEVELS[setup.level], ...setup.tools];

	if (!allowed.some((pattern) => matches(pattern, name))) {
		return `This routine may not use ${name}. Say so in your result if you need it: an Editor decides what a routine may use.`;
	}

	const ban = typeof args.command === "string" ? bannedBy(setup.bans, args.command) : undefined;

	return ban === undefined ? undefined : `\`${ban}\` is banned in this routine. Don't try it another way.`;
}
