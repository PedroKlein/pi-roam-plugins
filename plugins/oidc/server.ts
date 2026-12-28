import {
	allow,
	type Context,
	type Ctx,
	constant,
	contribute,
	defineFacet,
	deny,
	type PersonId,
	type PiRoamPrincipal,
	reportError,
	sleep,
} from "@earendil-works/pi-roam/v1";
import {
	ConfigFiles,
	configFile,
	Http,
	PageHeadScripts,
	People,
	ServerRuntime,
	thingServer,
	WorkerRunnerWraps,
} from "@earendil-works/pi-roam/v1/server";
import { SignInFlow, SignInProviders } from "@earendil-works/pi-roam/v1/server/sign-in";
import { OidcMode, OidcSettings } from "./contract.ts";
import { oidcPlugin } from "./plugin.ts";
import { checkAgents, rememberGroups, settleAgents, settleDevice, settleRoles } from "./src/access.ts";
import { AgentGuard } from "./src/agents.ts";
import { endOld } from "./src/ending.ts";
import { OidcFile, PROVIDERS_MAX, type Setup, setupOf } from "./src/file.ts";
import { Flow } from "./src/flow.ts";
import { Kept, serveKept } from "./src/kept.ts";
import { onlyOidc } from "./src/only-oidc.ts";
import { hostOf, signedOutScript } from "./src/pages.ts";
import { freePlace, providerRoutes, sharedPages } from "./src/routes.ts";

const CHECK_MS = 60_000;
const ASK_MS = 5 * 60_000;
const HOUR_MS = 3_600_000;

export default defineFacet((host, facet) => {
	/** What the file says, for requests; `undefined` until it was read, when no way in is open. */
	let setup: Setup | undefined;
	let recheck = (): void => undefined;
	const flow = new Flow();

	facet.contribute(ConfigFiles, [OidcFile]);
	facet.contribute(Http, { wraps: [onlyOidc(() => setup)] });
	serveKept(host);

	host.serve(
		OidcMode,
		(_params, _principal, _admitted, self) => {
			const file = self.follow(configFile(self, OidcFile).attach);

			return { active: self.derive([file], ([now]) => setupOf(now).file !== "none") };
		},
		{ admit: (_params, { kind }) => constant(kind === "person" ? allow({}) : deny("only people sign in")) },
	);

	thingServer(host, OidcSettings, {
		implement: ({ self }) => {
			const file = self.follow(configFile(self, OidcFile).attach);
			const kept = self.get(Kept, {});
			const { identities } = self.get(SignInFlow, {});
			const owner = self.writable<PersonId | null>(null);

			self.onLive(async (ctx) => {
				owner.set((await (await ctx.get(People, {})).owner({}, ctx)).person);
			});

			const own = self.liveQuery(
				identities.ofPerson,
				self.derive([owner], ([person]) => ({ person: person ?? ("" as PersonId) })),
				{ first: 100 },
			);

			// A query's arguments can't follow the file themselves.
			const ways = self.writable<readonly string[]>([]);

			self.on(file, ({ value }) => {
				ways.set(setupOf(value).providers.map(({ way }) => way));
			});

			const people = Array.from({ length: PROVIDERS_MAX }, (_none, at) =>
				self.count(
					identities.ofProvider,
					self.derive([ways], ([now]) => ({ provider: now[at] ?? "" })),
				),
			);

			const counts = self.derive(people, (now) => [...now]);

			return {
				setup: () =>
					self.derive(
						[file, kept.groups, kept.seen, owner, own, counts],
						([now, groups, seen, person, { rows: mine }, counted]) => {
							const { file: state, providers, hours, onlyOwners } = setupOf(now);

							return {
								file: state,
								hours,
								onlyOwners,
								owner: person,
								providers: providers.map(({ key, way, title, issuer, faults, groups: listed }, at) => {
									const {
										answers = null,
										askedAt = null,
										noGroups = false,
									} = seen.find((one) => one.way === way) ?? {};

									return {
										key,
										title,
										host: hostOf(issuer),
										answers,
										askedAt,
										problems: [...faults, ...(noGroups ? [{ kind: "no-groups" as const }] : [])],
										people: counted[at] ?? 0,
										linked: mine.some(({ provider }) => provider === way),
										groups: listed.map(({ claim, name, role }) => ({
											claim,
											name,
											role,
											group: groups.find((one) => one.way === way && one.name === name)?.group ?? null,
										})),
									};
								}),
							};
						},
					),
			};
		},
	});

	contribute(host, oidcPlugin.id("pages"), (self) => {
		const state = self.follow(configFile(self, OidcFile).attach);

		self.contribute(
			SignInProviders,
			sharedPages(() => setupOf(state.value)),
		);
	});

	// An object gives a registry one value, and what it gives can change but not go: a place for each provider there may be.
	for (let at = 0; at < PROVIDERS_MAX; at += 1) {
		contribute(host, oidcPlugin.id(`provider-${String(at)}`), (self) => {
			const state = self.follow(configFile(self, OidcFile).attach);
			const runtime = self.registry(ServerRuntime);
			const kept = self.get(Kept, {});
			const place = self.writable(freePlace(at));

			const signedIn = async (person: PersonId, way: string, context: Context): Promise<void> => {
				const now = setupOf(state.value);

				await runtime.value.host.root(async (ctx) => {
					await rememberGroups(person, way, ctx);
					await settleRoles(now, ctx);
					await settleDevice(person, keepsOffDevice(now, kept.offDevice.value), ctx);
				}, context);

				recheck();
			};

			self.on(state, ({ value }) => {
				const provider = setupOf(value).providers.filter(({ faults }) => faults.length === 0)[at];

				place.set(
					provider === undefined
						? freePlace(at)
						: providerRoutes(provider, { flow, setup: () => setupOf(state.value), signedIn }),
				);
			});

			self.contribute(SignInProviders, place);
		});
	}

	contribute(host, oidcPlugin.id("sign-in"), (self) => {
		const state = self.follow(configFile(self, OidcFile).attach);
		const runtime = self.registry(ServerRuntime);
		const kept = self.get(Kept, {});
		const now = (): Setup => setupOf(state.value);

		const asServer = async <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>, context: Context): Promise<T> =>
			runtime.value.host.root(run, context);

		const keepsOff = (): boolean => keepsOffDevice(now(), kept.offDevice.value);

		const guard = new AgentGuard({
			isOn: keepsOff,
			settle: async (session, context) => asServer(async (ctx) => settleAgents(session, ctx), context),
			check: async (session, ms, context) => asServer(async (ctx) => checkAgents(session, ms, ctx), context),
		});

		self.contribute(WorkerRunnerWraps, (inner) => guard.wrap(inner));

		recheck = () => {
			guard.recheck();
		};

		const script = self.writable({ when: "signedOut" as const, source: "" });
		self.contribute(PageHeadScripts, script);

		const settle = async (ctx: Context): Promise<void> => {
			const { file, hours, providers } = now();

			await asServer(async (root) => {
				const ways = file === "unreadable" ? undefined : providers.map(({ way }) => way);
				const people = await endOld({ ways, age: file === "none" ? undefined : hours * HOUR_MS }, root);

				if (file === "unreadable") {
					return;
				}

				for (const person of new Set([...people, ...kept.offDevice.value])) {
					await settleDevice(person, keepsOff(), root);
				}
			}, ctx);
		};

		const settled = async (ctx: Context): Promise<void> =>
			settle(ctx).catch((error: unknown) => {
				reportError("pedroklein.oidc: bringing sign-ins and roles in line with the file", error, ctx);
			});

		const ask = async (ctx: Ctx): Promise<void> => {
			const { see } = await ctx.get(Kept, {});

			await Promise.all(
				now()
					.providers.filter(({ faults }) => faults.length === 0)
					.map(async (provider) => {
						const answers = await flow.ask(provider).then(
							() => true,
							() => false,
						);

						await see({ way: provider.way, answers }, ctx);
					}),
			);
		};

		self.on(state, async (_call, ctx) => {
			setup = now();
			script.set({ when: "signedOut", source: setup.file === "none" ? "" : signedOutScript });
			await settled(ctx);

			if (setup.file !== "unreadable") {
				await asServer(async (root) => settleRoles(now(), root), ctx);
			}

			guard.recheck();
			await ask(ctx);
		});

		self.onLive(async (ctx) => {
			while (ctx.abortSignal?.aborted !== true) {
				await sleep(Math.min(CHECK_MS, now().hours * HOUR_MS), ctx);
				await settled(ctx);
			}
		});

		self.onLive(async (ctx) => {
			while (ctx.abortSignal?.aborted !== true) {
				await sleep(ASK_MS, ctx);
				await ask(ctx);
			}
		});

		self.open(
			async () => Promise.resolve(guard),
			() => {
				guard.end();
			},
		);
	});
});

/** With a file that can't be read, whoever is kept off already tells that the option was on. */
function keepsOffDevice({ file, onlyOwners }: Setup, offDevice: readonly PersonId[]): boolean {
	return file === "unreadable" ? offDevice.length > 0 : onlyOwners;
}
