// The settings: their changes, and `web.json`, the file they can be kept in. Pure, for every facet.
import { checkValue, invalid } from "@earendil-works/pi-roam/v1";
import { Settings } from "../contract.ts";
import { FIRST_SETTINGS, isProviderId, type Provider, type ProviderId } from "./providers.ts";

/** What a new Pi starts with: Brave, with Exa behind it. */
export const FIRST: Settings = {
	providers: [FIRST_SETTINGS.brave, FIRST_SETTINGS.exa],
	reading: { offerBrowser: true, privateAddresses: false },
};

export function withProvider(settings: Settings, provider: ProviderId): Settings {
	return settings.providers.some(({ use }) => use === provider)
		? settings
		: { ...settings, providers: [...settings.providers, FIRST_SETTINGS[provider]] };
}

export function withSettings(settings: Settings, provider: Provider): Settings {
	if (!settings.providers.some(({ use }) => use === provider.use)) {
		throw invalid("args", `web: ${provider.use} is not one of the providers`);
	}

	return { ...settings, providers: settings.providers.map((row) => (row.use === provider.use ? provider : row)) };
}

export function withoutProvider(settings: Settings, provider: ProviderId): Settings {
	return { ...settings, providers: settings.providers.filter(({ use }) => use !== provider) };
}

export function withMoved(settings: Settings, provider: ProviderId, to: number): Settings {
	const moved = settings.providers.find(({ use }) => use === provider);

	return moved === undefined
		? settings
		: { ...settings, providers: withoutProvider(settings, provider).providers.toSpliced(to, 0, moved) };
}

type Json = Readonly<Record<string, unknown>>;

/** A `web.json`: what it sets, and all it holds. */
export interface ParsedFile {
	readonly settings: Settings;
	readonly unknown: readonly string[];
	readonly raw: Json;
}

/** Reads the text of a `web.json`; what it leaves out is as on a new Pi. Throws what is wrong with it. */
export function parseFile(text: string): ParsedFile {
	const raw: unknown = JSON.parse(text);

	if (!isObject(raw) || !Array.isArray(raw["providers"])) {
		throw new Error('it needs a list of "providers"');
	}

	const rows = raw["providers"] as readonly unknown[];
	const uses = rows.map((row) => (isObject(row) && typeof row["use"] === "string" ? row["use"] : undefined));
	const nameless = uses.indexOf(undefined);

	if (nameless !== -1) {
		throw new Error(`provider ${String(nameless + 1)} has no "use"`);
	}

	const twice = uses.find((use, at) => uses.indexOf(use) !== at);

	if (twice !== undefined) {
		throw new Error(`"${twice}" is in it twice`);
	}

	const settings = {
		providers: rows.flatMap((row, at) => {
			const use = uses[at];

			return isProviderId(use) ? [known({ ...FIRST_SETTINGS[use], ...(row as Json) }, FIRST_SETTINGS[use])] : [];
		}),
		reading: known({ ...FIRST.reading, ...(isObject(raw["reading"]) ? raw["reading"] : {}) }, FIRST.reading),
	};

	const problem = checkValue(Settings, settings);

	if (problem !== undefined) {
		throw new Error(problem);
	}

	return {
		settings: settings as Settings,
		unknown: uses.filter((use): use is string => use !== undefined && !isProviderId(use)),
		raw,
	};
}

/**
 * `settings` as the text of a `web.json`. What `before` held and this version doesn't know stays: a provider after the
 * one it followed, a field where it was.
 */
export function fileText(settings: Settings, before?: { readonly raw: Json; readonly text: string }): string {
	const old = (before?.raw["providers"] ?? []) as readonly Json[];
	const rowOf = (use: string) => old.find((row) => row["use"] === use);
	const providers: Json[] = settings.providers.map((provider) => ({ ...rowOf(provider.use), ...provider }));

	for (const [at, row] of old.entries()) {
		if (!isProviderId(row["use"])) {
			const followed = old.slice(0, at).findLast((other) => providers.some(({ use }) => use === other["use"]));
			const place = followed === undefined ? 0 : providers.findIndex(({ use }) => use === followed["use"]) + 1;
			providers.splice(place, 0, row);
		}
	}

	const reading = { ...(before?.raw["reading"] as Json | undefined), ...settings.reading };
	const indent = /^[ \t]+/m.exec(before?.text ?? "")?.[0] ?? "  ";

	return `${JSON.stringify({ ...before?.raw, providers, reading }, null, indent)}\n`;
}

const isObject = (value: unknown): value is Json =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/** The fields of `value` that `shape` has. */
const known = (value: Json, shape: object): Json =>
	Object.fromEntries(Object.entries(value).filter(([key]) => key in shape));
