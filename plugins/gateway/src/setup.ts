// A gateway's configuration as data: each change of it, and the order a request tries its providers in.
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import type { ModelId, ProviderId } from "@earendil-works/pi-roam/v1/providers";
import type { Resets, Rest, Setup } from "../contract.ts";

export const EMPTY_SETUP: Setup = { providers: [], aliases: [], pinned: null };

const HOUR_MS = 3_600_000;

type ProviderSetup = Setup["providers"][number];

/** `setup` with `alias` in it. */
export function withAlias(setup: Setup, alias: ModelId): Setup {
	return setup.aliases.some((row) => row.alias === alias)
		? setup
		: { ...setup, aliases: [...setup.aliases, { alias, models: [] }] };
}

/** `setup` without `alias`. */
export function withoutAlias(setup: Setup, alias: ModelId): Setup {
	return { ...setup, aliases: setup.aliases.filter((row) => row.alias !== alias) };
}

/** `setup` with `provider` in it, tried last. */
export function withProvider(setup: Setup, provider: ProviderId): Setup {
	return setup.providers.some((row) => row.provider === provider)
		? setup
		: { ...setup, providers: [...setup.providers, { provider, reserve: false, resets: "after-hour" }] };
}

/** `setup` without `provider`, its models and its pin. */
export function withoutProvider(setup: Setup, provider: ProviderId): Setup {
	return {
		providers: setup.providers.filter((row) => row.provider !== provider),
		aliases: setup.aliases.map(({ alias, models }) => ({
			alias,
			models: models.filter((cell) => cell.provider !== provider),
		})),
		pinned: setup.pinned === provider ? null : setup.pinned,
	};
}

/** `setup` with `alias` running on `model` at `provider`, or on nothing there. */
export function withModel(setup: Setup, alias: ModelId, provider: ProviderId, model: ModelId | null): Setup {
	const base = model === null ? setup : withProvider(withAlias(setup, alias), provider);

	return {
		...base,
		aliases: base.aliases.map((row) =>
			row.alias === alias
				? {
						alias,
						models: [
							...row.models.filter((cell) => cell.provider !== provider),
							...(model === null ? [] : [{ provider, model }]),
						],
					}
				: row,
		),
	};
}

/** `setup` with `provider`'s fields given changed, moved to `position` when given. */
export function withProviderFields(
	setup: Setup,
	provider: ProviderId,
	fields: { readonly reserve?: boolean; readonly resets?: Resets; readonly position?: number },
): Setup {
	const current = setup.providers.find((row) => row.provider === provider);

	if (current === undefined) {
		return setup;
	}

	const changed: ProviderSetup = {
		provider,
		reserve: fields.reserve ?? current.reserve,
		resets: fields.resets ?? current.resets,
	};

	if (fields.position === undefined) {
		return { ...setup, providers: setup.providers.map((row) => (row.provider === provider ? changed : row)) };
	}

	const others = setup.providers.filter((row) => row.provider !== provider);

	return { ...setup, providers: others.toSpliced(fields.position, 0, changed) };
}

/** The rests of `resting` still running at `now`. */
export function restingAt(resting: readonly Rest[], now: number): Rest[] {
	return resting.filter(({ until }) => until > now);
}

/** A provider an alias can run on, with its model there. */
export interface Candidate {
	readonly provider: ProviderId;
	readonly model: ModelId;
}

/** The providers in the configured order: the pinned one first, reserve ones only while pinned. */
export function inOrder({ providers, pinned }: Setup): ProviderId[] {
	const others = providers.filter(({ provider, reserve }) => provider !== pinned && !reserve);

	return [...providers.filter(({ provider }) => provider === pinned), ...others].map(({ provider }) => provider);
}

/** The providers `alias` runs on, in the configured order, with its model at each. */
export function candidates(setup: Setup, alias: ModelId): Candidate[] {
	const models = setup.aliases.find((row) => row.alias === alias)?.models ?? [];

	return inOrder(setup).flatMap((provider) => models.filter((cell) => cell.provider === provider));
}

/**
 * The providers in the order they are tried at `now`: those awake, then the resting ones, the soonest back first. A rest
 * is a guess, so a resting provider is still better than no answer.
 */
export function queue(setup: Setup, resting: readonly Rest[], now: number): ProviderId[] {
	const until = new Map(restingAt(resting, now).map((rest) => [rest.provider, rest.until]));

	return inOrder(setup).toSorted((a, b) => (until.get(a) ?? 0) - (until.get(b) ?? 0));
}

/** Where a request of `alias` goes at `now`, first to last. */
export function attempts(setup: Setup, resting: readonly Rest[], alias: ModelId, now: number): Candidate[] {
	const models = candidates(setup, alias);

	return queue(setup, resting, now).flatMap((provider) => models.filter((cell) => cell.provider === provider));
}

/**
 * The period a limit's own words name (`Daily spending limit reached`: the day's), which resets at the next UTC day or
 * month; `undefined` when they name none.
 */
export function resetsNamedIn(reason: string): Resets | undefined {
	const period = /\b(daily|monthly)\b[^.]*\blimit\b/i.exec(reason)?.[1]?.toLowerCase();

	if (period === undefined) {
		return undefined;
	}

	return period === "daily" ? "utc-day" : "utc-month";
}

/** When a limit hit at `now` resets. */
export function resetAt(resets: Resets, now: number): EpochMs {
	const at = new Date(now);
	const [year, month, day, hour] = [at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate(), at.getUTCHours()];

	switch (resets) {
		case "after-hour":
			return (now + HOUR_MS) as EpochMs;
		case "utc-hour":
			return Date.UTC(year, month, day, hour + 1) as EpochMs;
		case "utc-day":
			return Date.UTC(year, month, day + 1) as EpochMs;
		case "utc-month":
			return Date.UTC(year, month + 1) as EpochMs;
	}
}
