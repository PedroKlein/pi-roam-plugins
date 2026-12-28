// `gateway.json`, a gateway's configuration as a file to commit. It names providers as people do, since their ids differ
// on every Pi. Pure: parsing, and between a file and a gateway's setup.
import { arr, checkValue, map, obj, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { ModelId, type ProviderId } from "@earendil-works/pi-roam/v1/providers";
import { Alias, Resets, type Setup } from "../contract.ts";

const FileSetup = obj({
	order: arr(str({ min: 1 })),
	reserve: opt(arr(str())),
	resets: opt(map(Resets)),
	aliases: map(map(ModelId)),
});

/** What `gateway.json` holds. */
export type FileSetup = Static<typeof FileSetup>;

/** What a file sets, and the names in it that no provider here has. */
export interface Resolved {
	readonly setup: Omit<Setup, "pinned">;
	readonly missing: readonly string[];
}

const DEFAULT_RESETS: Resets = "after-hour";

/** The text of a `gateway.json`; throws what is wrong with it. */
export function parseFile(text: string): FileSetup {
	const value: unknown = JSON.parse(text);
	const problem = checkValue(FileSetup, value);

	if (problem !== undefined) {
		throw new Error(problem);
	}

	const file = value as FileSetup;
	const badAlias = Object.keys(file.aliases).find((alias) => checkValue(Alias, alias) !== undefined);

	if (badAlias !== undefined) {
		throw new Error(`"${badAlias}" can't be an alias: use lowercase letters, digits, dots and dashes`);
	}

	return file;
}

/** `file` as text, indented as `before` was. */
export function fileText(file: FileSetup, before = ""): string {
	return `${JSON.stringify(file, null, /^[ \t]+/m.exec(before)?.[0] ?? "  ")}\n`;
}

/** Every provider `file` names, in its order: those it orders, then those only its aliases name. */
export function namesIn(file: FileSetup): string[] {
	return [...new Set([...file.order, ...Object.values(file.aliases).flatMap((models) => Object.keys(models))])];
}

/** `file` as a setup, with each provider `idOf` knows. */
export function fromFile(file: FileSetup, idOf: (name: string) => ProviderId | undefined): Resolved {
	const names = namesIn(file);

	const providers = names.flatMap((name) => {
		const provider = idOf(name);

		return provider === undefined
			? []
			: [
					{
						provider,
						reserve: file.reserve?.includes(name) === true,
						resets: file.resets?.[name] ?? DEFAULT_RESETS,
					},
				];
	});

	const aliases = Object.entries(file.aliases).map(([alias, models]) => ({
		alias: alias as ModelId,
		models: Object.entries(models).flatMap(([name, model]) => {
			const provider = idOf(name);

			return provider === undefined ? [] : [{ provider, model }];
		}),
	}));

	return { setup: { providers, aliases }, missing: names.filter((name) => idOf(name) === undefined) };
}

/** `setup` as a file. What `before` says of its `missing` providers stays, each after the provider it followed. */
export function toFile(
	setup: Setup,
	nameOf: (provider: ProviderId) => string,
	before?: { readonly file: FileSetup; readonly missing: readonly string[] },
): FileSetup {
	const order = setup.providers.map(({ provider }) => nameOf(provider));
	const names = before === undefined ? [] : namesIn(before.file);
	const missing = new Set(before?.missing);

	for (const [at, name] of names.entries()) {
		if (missing.has(name)) {
			const previous = names.slice(0, at).findLast((other) => order.includes(other));
			order.splice(previous === undefined ? 0 : order.indexOf(previous) + 1, 0, name);
		}
	}

	const rowOf = new Map(setup.providers.map((row) => [nameOf(row.provider), row]));

	const reserve = order.filter((name) => rowOf.get(name)?.reserve ?? before?.file.reserve?.includes(name) ?? false);

	const resets = order.flatMap((name) => {
		const value = rowOf.get(name)?.resets ?? before?.file.resets?.[name] ?? DEFAULT_RESETS;

		return value === DEFAULT_RESETS ? [] : [[name, value] as const];
	});

	const aliases = setup.aliases.map(({ alias, models }) => {
		const kept = before?.file.aliases[alias];

		const cells = order.flatMap((name) => {
			const model = missing.has(name)
				? kept?.[name]
				: models.find(({ provider }) => provider === rowOf.get(name)?.provider)?.model;

			return model === undefined ? [] : [[name, model] as const];
		});

		return [alias, Object.fromEntries(cells)] as const;
	});

	return {
		order,
		...(reserve.length === 0 ? {} : { reserve }),
		...(resets.length === 0 ? {} : { resets: Object.fromEntries(resets) }),
		aliases: Object.fromEntries(aliases),
	};
}
