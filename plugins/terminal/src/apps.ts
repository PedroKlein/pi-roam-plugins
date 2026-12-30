import type { App } from "../contract.ts";

const starter = (id: string, command: string, key: string): App => ({
	id,
	name: id,
	command,
	key,
	shows: "window",
	tells: false,
	agents: false,
});

/** The apps that come with the plugin. */
export const STARTERS: readonly App[] = [
	starter("lazygit", "lazygit", "ctrl+shift+g"),
	starter("lazydocker", "lazydocker", "ctrl+shift+d"),
	starter("k9s", "k9s", "ctrl+shift+u"),
	starter("nvim", "nvim .", "ctrl+shift+e"),
];

/** Version 1 gave the starters Cmd on a Mac; a key somebody chose stays. */
export function withCtrlKeys(apps: readonly App[]): App[] {
	return apps.map((app) => {
		const key = STARTERS.find(({ id }) => id === app.id)?.key;

		return key !== undefined && app.key === key.replace("ctrl", "mod") ? { ...app, key } : app;
	});
}

/** The program that `command` starts, to look for it; nothing for what a shell must read first. */
export function programOf(command: string): string | undefined {
	const [first = ""] = command.trim().split(/\s+/);

	return /^[\w./~+-]+$/.test(first) ? first : undefined;
}

/** The apps of several places, nearest last, without those a nearer app of the same name stands in for. */
export function nearestApps<T extends { readonly apps: readonly App[] }>(places: readonly T[]): T[] {
	return places.map((place, at) => {
		const nearer = new Set(places.slice(at + 1).flatMap(({ apps }) => apps.map(({ name }) => name)));

		return { ...place, apps: place.apps.filter(({ name }) => !nearer.has(name)) };
	});
}
