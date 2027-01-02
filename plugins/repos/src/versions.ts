// Which version of a package a repo names in its package.json or go.mod files, and whether another one fits it.
import type { Read } from "../contract.ts";

type Numbers = readonly [major: number, minor: number, patch: number];

const RANGE = /^(\^|~|>=|=)?\s*v?(\d+)\.(\d+)\.(\d+)(?:[-+][\w.+-]*)?$/;
const LAST_VERSION = /(\d+)\.(\d+)\.(\d+)(?:[-+][\w.+-]*)?$/;

const DEPENDENCIES = ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"] as const;

/** The name a package.json's `text` gives its package. */
export function nameInPackageJson(text: string): string | undefined {
	try {
		const { name } = JSON.parse(text) as { name?: unknown };

		return typeof name === "string" && name !== "" ? name : undefined;
	} catch {
		return undefined;
	}
}

/** The ranges a package.json's `text` gives package `name`. */
export function rangesInPackageJson(text: string, name: string): string[] {
	let json: Record<string, Record<string, unknown> | undefined>;

	try {
		json = JSON.parse(text) as typeof json;
	} catch {
		return [];
	}

	return DEPENDENCIES.flatMap((kind) => {
		const range = json[kind]?.[name];

		return typeof range === "string" ? [range] : [];
	});
}

/** The versions a go.mod's `text` requires of the modules in `repo` (`host/owner/repo`). */
export function rangesInGoMod(text: string, repo: string): string[] {
	return text.split("\n").flatMap((line) => {
		const [module = "", version = ""] = line
			.trim()
			.replace(/^require\s+/, "")
			.split(/\s+/);

		return `${module.toLowerCase()}/`.startsWith(`${repo.toLowerCase()}/`) && version.startsWith("v")
			? [version]
			: [];
	});
}

/** A file in which a repo names the versions it uses. */
export interface Manifest {
	readonly file: string;
	readonly text: string;
}

/** The version of a read's repo that `manifests` name, when it isn't the one read. */
export function versionUsed(
	manifests: readonly Manifest[],
	{ repo, version, package: name }: Pick<Read, "repo" | "version" | "package">,
): string | undefined {
	if (version === undefined) {
		return undefined;
	}

	const ranges = manifests.flatMap(({ file, text }) => {
		if (file.endsWith("go.mod")) {
			return rangesInGoMod(text, repo);
		}

		return name === undefined ? [] : rangesInPackageJson(text, name);
	});

	return otherVersion(version, ranges);
}

/**
 * The version `ranges` ask for when none of them takes `version` (`v1.2.0`, `name@1.2.0`); `undefined` when one does
 * or when it can't be told (a commit, a range this doesn't read).
 */
export function otherVersion(version: string, ranges: readonly string[]): string | undefined {
	const read = numbers(LAST_VERSION.exec(version), 1);
	const asked = ranges.map((range) => RANGE.exec(range));

	if (read === undefined || asked.some((match) => match === null || takes(match, read))) {
		return undefined;
	}

	return asked[0]?.[0].replace(/^[^\d]*/, "");
}

function takes(range: RegExpExecArray, [major, minor, patch]: Numbers): boolean {
	const base = numbers(range, 2);

	if (base === undefined) {
		return false;
	}

	const [baseMajor, baseMinor, basePatch] = base;
	const sameMinor = major === baseMajor && minor === baseMinor;
	const later = major - baseMajor || minor - baseMinor || patch - basePatch;

	if (range[1] === "^") {
		return later >= 0 && (baseMajor === 0 ? sameMinor : major === baseMajor);
	}

	if (range[1] === "~") {
		return later >= 0 && sameMinor;
	}

	return range[1] === ">=" ? later >= 0 : later === 0;
}

function numbers(match: RegExpExecArray | null, from: number): Numbers | undefined {
	return match === null ? undefined : [Number(match[from]), Number(match[from + 1]), Number(match[from + 2])];
}
