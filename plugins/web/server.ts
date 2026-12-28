// Web on the server: a place's settings, their file and their keys, the searches and pages its agents ask for, and
// each session's sources.
import {
	arr,
	type Context,
	type Ctx,
	defineFacet,
	invalid,
	obj,
	type PiRoamPrincipal,
	plugin,
	reportError,
	str,
	type ThingId,
} from "@earendil-works/pi-roam/v1";
import {
	ServerRuntime,
	serveRequestTypes,
	serveSelections,
	setRowFacts,
	Things,
	thingServer,
} from "@earendil-works/pi-roam/v1/server";
import { Secrets, withSecret } from "@earendil-works/pi-roam/v1/server/secrets";
import {
	type Failed,
	PageRequest,
	Settings,
	SettingsFile,
	StoppedRequest,
	type Tried,
	Usage,
	WebKind,
	WebsBelow,
} from "./contract.ts";
import { webPlugin } from "./plugin.ts";
import { FIRST_SETTINGS, needsKey, type Provider, ProviderId, priceOf } from "./src/providers.ts";
import { readPage } from "./src/read-page.ts";
import { type Query, SearchError, searchWith } from "./src/search.ts";
import { FIRST, withMoved, withoutProvider, withProvider, withSettings } from "./src/settings.ts";
import { changeSettings, type Held, keepIn, readAgain, watchFile } from "./src/settings-file.ts";
import { SourceStore, serveSources } from "./src/sources.ts";
import { checkThisDevice } from "./src/this-device.ts";

const Kept = webPlugin.thingValue(WebKind, "kept", {
	version: 1,
	schema: obj({ settings: Settings, file: SettingsFile }),
	empty: { settings: FIRST, file: { path: "", problem: "", unknown: [] } },
});

const Tokens = webPlugin.thingValue(WebKind, "tokens", {
	version: 1,
	schema: arr(obj({ provider: ProviderId, token: str() })),
	empty: [],
});

const Used = webPlugin.thingValue(WebKind, "used", { version: 1, schema: Usage, empty: [] });

/** The plugin a person opens a page in that agents can't read. */
const BROWSER = plugin("pedroklein.browser").name;
const MONTHS_KEPT = 12;
/** What "Try a search" searches for. */
const TRY: Query = { text: "weather tomorrow" };

const summaryOf = ({ providers }: Settings, file: string) => ({ providers: providers.map(({ use }) => use), file });

export default defineFacet((host, self) => {
	serveRequestTypes(self, [PageRequest, StoppedRequest]);
	serveSelections(host, [WebsBelow]);
	serveSources(host);
	/** Webs whose summary tells more than what they were made with: `made` can run after their first change. */
	const changed = new Set<ThingId>();

	thingServer(host, WebKind, {
		values: [Kept, Tokens, Used],
		making: async ({ thing, workspace, input, by }, ctx) => {
			if (input.settings !== undefined) {
				if (input.settings.reading.privateAddresses && (by.kind === "person" || by.kind === "agent")) {
					await checkThisDevice(workspace, by, ctx);
				}

				await Kept.start(thing, { settings: input.settings, file: { path: "", problem: "", unknown: [] } }, ctx);
			}
		},
		made: async ({ thing, input }, ctx) => {
			const summary = summaryOf(input.settings ?? FIRST, "");
			const things = await ctx.get(Things, {});

			if (!changed.has(thing)) {
				await setRowFacts(things, WebKind, { row: thing, summary }, ctx);
			}
		},
		implement: ({ thing, workspace, caller, self: object }) => {
			const kept = Kept.at(object, thing);
			const tokens = Tokens.at(object, thing);
			const used = Used.at(object, thing);
			const things = object.get(Things, {});
			const secrets = object.get(Secrets, {});
			const sources = object.get(SourceStore, {});
			const runtime = object.registry(ServerRuntime);
			const settings = object.derive([kept.value], ([now]) => now.settings);
			const file = object.derive([kept.value], ([now]) => now.file);

			const held: Held = {
				thing,
				settings: () => kept.value.value.settings,
				file: () => kept.value.value.file,
				keep: async (now, where, ctx) => {
					const before = kept.value.value;

					if (JSON.stringify(before) === JSON.stringify({ settings: now, file: where })) {
						return;
					}

					await kept.update(() => ({ settings: now, file: where }), ctx);
					changed.add(thing);

					await setRowFacts(things, WebKind, { row: thing, summary: summaryOf(now, where.path) }, ctx);
				},
			};

			const again = async (ctx: Context) => runtime.value.host.root(async (root) => readAgain(held, root), ctx);

			// While someone looks at the settings, a change of their file shows by itself.
			let stop: (() => void) | undefined;
			let watched = "";

			const follow = async (ctx: Context): Promise<void> => {
				const { path } = held.file();

				if (path === watched) {
					return;
				}

				stop?.();
				stop = undefined;
				watched = path;

				if (path !== "") {
					stop = await watchFile(path, () => {
						again(ctx).catch((error: unknown) => {
							reportError("web: the settings file wasn't read again", error, ctx);
						});
					});
				}
			};

			if (caller.kind === "person") {
				object.open(
					async (ctx) => {
						await again(ctx);
						await follow(ctx);
					},
					() => {
						stop?.();
					},
				);

				object.on(file, async (_change, ctx) => follow(ctx));
			}

			const change = async (how: (now: Settings) => Settings, ctx: Ctx<PiRoamPrincipal>) =>
				changeSettings(held, how, ctx);

			const tokenOf = (provider: ProviderId) => tokens.value.value.find((row) => row.provider === provider)?.token;

			const forget = async (provider: ProviderId, ctx: Ctx<PiRoamPrincipal>): Promise<void> => {
				const token = tokenOf(provider);

				if (token !== undefined) {
					await tokens.update((rows) => rows.filter((row) => row.token !== token), ctx);
					await secrets.remove({ thing, token }, ctx);
				}
			};

			const searchOnce = async (provider: Provider, query: Query, ctx: Ctx<PiRoamPrincipal>) => {
				const token = tokenOf(provider.use);

				const key =
					token === undefined
						? ""
						: await withSecret(secrets, { thing, token }, (bytes) => new TextDecoder().decode(bytes), ctx);

				const results = (await searchWith(provider, key, query, ctx.abortSignal)).filter(({ url }) =>
					/^https?:/.test(url),
				);

				await used.update((rows) => counted(rows, provider), ctx);

				return results;
			};

			const usable = (provider: Provider) => !needsKey(provider.use) || tokenOf(provider.use) !== undefined;

			return {
				settings: () => settings,
				file: () => file,
				usage: () => used.value,
				keys: () => object.derive([tokens.value], ([rows]) => rows.map(({ provider }) => provider)),
				addProvider: async ({ provider }, ctx) => change((now) => withProvider(now, provider), ctx),
				setProvider: async ({ provider }, ctx) => change((now) => withSettings(now, provider), ctx),
				moveProvider: async ({ provider, to }, ctx) => change((now) => withMoved(now, provider, to), ctx),
				removeProvider: async ({ provider }, ctx) => {
					await change((now) => withoutProvider(now, provider), ctx);
					await forget(provider, ctx);

					return null;
				},
				setReading: async ({ reading }, ctx) => {
					if (reading.privateAddresses && !settings.value.reading.privateAddresses) {
						await checkThisDevice(workspace, caller, ctx);
					}

					return change((now) => ({ ...now, reading }), ctx);
				},
				setKey: async ({ provider, key }, ctx) => {
					const before = tokenOf(provider);
					const token = await secrets.put({ thing, value: new TextEncoder().encode(key.trim()) }, ctx);

					await tokens.update(
						(rows) => [...rows.filter((row) => row.provider !== provider), { provider, token }],
						ctx,
					);

					if (before !== undefined) {
						await secrets.remove({ thing, token: before }, ctx);
					}

					return null;
				},
				tryProvider: async ({ provider: use }, ctx): Promise<Tried> => {
					await again(ctx);
					const provider = held.settings().providers.find((row) => row.use === use) ?? FIRST_SETTINGS[use];

					if (!usable(provider)) {
						return { kind: "failed", why: "no-key" };
					}

					const start = Date.now();

					try {
						const results = await searchOnce(provider, TRY, ctx);

						return { kind: "works", results: results.length, ms: Date.now() - start };
					} catch (error) {
						return { kind: "failed", why: whyOf(error) };
					}
				},
				keepIn: async ({ path }, ctx) => {
					if (path.trim() !== "") {
						await checkThisDevice(workspace, caller, ctx);
					}

					return keepIn(held, path.trim(), ctx);
				},
				search: async ({ query, recent, sites }, ctx) => {
					await again(ctx);
					const failed: Failed[] = [];

					for (const provider of held.settings().providers.filter(usable)) {
						try {
							const results = [...(await searchOnce(provider, { text: query, recent, sites }, ctx))];

							if (caller.kind === "agent") {
								await sources.found({ session: caller.session, words: query, results }, ctx);
							}

							return { kind: "found", provider: provider.use, results, failed };
						} catch (error) {
							failed.push({ provider: provider.use, why: whyOf(error) });
						}
					}

					return { kind: "stopped", failed };
				},
				read: async ({ url, from = 0, max }, ctx) => {
					if (caller.kind !== "agent") {
						throw invalid("args", "web: only an agent reads pages");
					}

					const { session } = caller;
					const known = await sources.page({ session, url }, ctx);

					if (known.dropped) {
						return { kind: "unread", url, why: "dropped", offer: false };
					}

					let page = from > 0 ? known.read : null;

					if (page === null) {
						await again(ctx);
						const got = await readPage(url, held.settings().reading.privateAddresses, ctx.abortSignal);

						if (got.kind === "unread") {
							await sources.unread({ session, url }, ctx);

							const offer =
								(got.why === "sign-in" || got.why === "blocked") &&
								held.settings().reading.offerBrowser &&
								runtime.value.plugins.rows().byName(BROWSER) !== undefined;

							return { kind: "unread", url, why: got.why, offer };
						}

						page = got.page;
						await sources.read({ session, url, ...page }, ctx);
					}

					const end = from + max;

					return {
						kind: "read",
						url,
						title: page.title,
						date: page.date,
						text: page.text.slice(from, end),
						next: page.text.length > end ? end : undefined,
					};
				},
			};
		},
	});
});

function whyOf(error: unknown): Failed["why"] {
	if (error instanceof SearchError) {
		return error.why;
	}

	throw error;
}

function counted(rows: Usage, provider: Provider): Usage {
	const month = new Date().toISOString().slice(0, 7);

	const oldest = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() - MONTHS_KEPT, 1))
		.toISOString()
		.slice(0, 7);

	const now = rows.find((row) => row.month === month && row.provider === provider.use);

	return [
		...rows.filter((row) => row !== now && row.month > oldest),
		{
			provider: provider.use,
			month,
			searches: (now?.searches ?? 0) + 1,
			cost: (now?.cost ?? 0) + priceOf(provider),
		},
	];
}
