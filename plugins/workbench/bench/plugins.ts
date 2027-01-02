// A plugin's folder, and the folders beside it that it can't run without.
import { existsSync } from "node:fs";
import { readdir, readFile, realpath } from "node:fs/promises";
import { dirname, join } from "node:path";

export interface Plugin {
	readonly folder: string;
	readonly name: string;
	readonly title: string;
	readonly version: string;
	readonly requires: readonly string[];
}

export async function pluginAt(folder: string): Promise<Plugin> {
	const file = join(folder, "plugin.json");

	if (!existsSync(file)) {
		throw new Error(`${folder} has no plugin.json`);
	}

	const { name, title, version, requires } = JSON.parse(await readFile(file, "utf8")) as Partial<Plugin>;

	return {
		folder: await realpath(folder),
		name: name ?? "",
		title: title ?? name ?? "",
		version: version ?? "",
		requires: requires ?? [],
	};
}

/** Every plugin in the folder that holds `folder`. */
export async function besides(folder: string): Promise<Plugin[]> {
	const root = dirname(folder);
	const names = (await readdir(root)).filter((name) => existsSync(join(root, name, "plugin.json"))).sort();

	return Promise.all(names.map(async (name) => pluginAt(join(root, name))));
}

/** The plugin's folder after those of the plugins it requires, when they stand beside it. */
export async function withBases(folder: string): Promise<string[]> {
	const all = new Map((await besides(folder)).map((plugin) => [plugin.name, plugin]));
	const found = new Set<string>();

	const add = (plugin: Plugin): void => {
		for (const name of plugin.requires) {
			const base = all.get(name);

			if (base !== undefined && !found.has(base.folder)) {
				add(base);
			}
		}

		found.add(plugin.folder);
	};

	add(await pluginAt(folder));

	return [...found];
}
