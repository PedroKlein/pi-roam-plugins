import { readFileSync } from "node:fs";
import { basename, join } from "node:path";

interface Manifest {
	readonly name: string;
	readonly title?: string;
}

const manifestOf = (folder: string): Manifest =>
	JSON.parse(readFileSync(join(folder, "plugin.json"), "utf8")) as Manifest;

/** The name a plugin's folder gives it. */
export const manifestName = (folder: string): string => manifestOf(folder).name;

/** What people call the plugin, also once its folder is gone. */
export function manifestTitle(folder: string): string {
	try {
		const { title, name } = manifestOf(folder);

		return title ?? name;
	} catch {
		return basename(folder);
	}
}
