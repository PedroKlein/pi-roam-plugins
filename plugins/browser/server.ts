// The plugin on the server: the tool switches' stored value, `BrowserView` for the people and agents present in a
// session, and the view socket (`/x/pedroklein.browser/view/<session>/<conversation>`) that relays the session's live browser to a
// page. Taking control needs Use on This device, the machine the browser runs on; watching needs only presence.
import {
	type Admission,
	type AdmitSelf,
	allow,
	BACKGROUND_CONTEXT,
	type Caller,
	type Ctx,
	callerKeyOf,
	checkValue,
	contribute,
	defineFacet,
	deny,
	type FacetHost,
	forbidden,
	type Host,
	type PiRoamPrincipal,
	type Reference,
	type RequestId,
	SessionId,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { ConversationKey, switchesValue } from "@earendil-works/pi-roam/v1/harness";
import {
	callerOfPrincipal,
	givesTo,
	Http,
	OneThing,
	People,
	RequestOutcomeOf,
	ServerRuntime,
	SessionAccess,
	serveRequestTypes,
	Things,
} from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { BrowserView, CopySignIns, HandOff, PageOpener, SWITCHES, ToolsKind, VIEW_PATH } from "./contract.ts";
import { browserPlugin } from "./plugin.ts";
import { actIn, addCookies, appOf, resize } from "./src/acting.ts";
import { type BrowserOwner, browserName, type Launch } from "./src/agent-browser.ts";
import { ChosenApp, serveBrowserApp } from "./src/browser-app.ts";
import {
	addStep,
	answerAsker,
	askControl,
	browserClosed,
	browserState,
	changeBrowser,
	drive,
	letGo,
	untilFree,
	viewBrowser,
	watchBrowser,
} from "./src/browsers.ts";
import { answerDialog, isRunning } from "./src/local-browser.ts";
import { shownToViewers, signInsOf } from "./src/session-switches.ts";
import { CLOSE_GONE, type PageSocket, relay } from "./src/stream.ts";
import { cookiesFor } from "./src/their-browser.ts";

// Version 2 added the tab switch, version 3 the dialog switch, version 4 the hand-off switch, version 5 the
// switches to inspect and to use more of a page, version 6 `signout`, version 7 `viewers`, version 8 `signins`: a stored list
// of switches off keeps the ones still known.
const ToolSwitches = browserPlugin.thingValue(ToolsKind, "switches", {
	...switchesValue(SWITCHES),
	version: 8,
	migrate: (old) =>
		Array.isArray(old)
			? old.filter(
					(s): s is (typeof SWITCHES)[number] =>
						typeof s === "string" && (SWITCHES as readonly string[]).includes(s),
				)
			: [],
});

const HIDDEN_CHECK_MS = 5000;

export default defineFacet((host, self) => {
	serveToolSwitches(host, ToolsKind, SWITCHES, ToolSwitches);
	serveRequestTypes(self, [HandOff, CopySignIns]);
	serveView(host);
	servePageOpener(host);
	serveViewSocket(host);
	serveBrowserApp(host);
});

function serveView(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		BrowserView,
		({ session, conversation }, principal, _admitted, self) => {
			const name = browserName({ session, conversation });
			const caller = callerOfPrincipal(principal);
			const things = self.get(Things, {});
			const device = self.get(OneThing, { kind: ThisDevice.name });
			const signIns = self.get(SignIns, {});
			const runtime = self.registry(ServerRuntime);
			const browser = self.writable(browserState(name));
			const chosen = self.get(ChosenApp, {});
			const launch = async (ctx: Ctx<PiRoamPrincipal>) => launchOf(session, name, chosen.path.value, ctx);

			self.open(
				async () =>
					Promise.resolve(
						watchBrowser(name, (now) => {
							browser.set(now);
						}),
					),
				(stop) => {
					stop();
				},
			);

			return {
				driver: self.derive([browser], ([{ driver }]) =>
					driver === null
						? null
						: { name: driver.name, you: principal.kind === "person" && driver.person === principal.person },
				),
				askers: self.derive([browser], ([{ askers }]) =>
					askers.map(({ person, name: asker }) => ({
						person,
						name: asker,
						you: principal.kind === "person" && person === principal.person,
					})),
				),
				tabs: self.derive([browser], ([{ tabs }]) => tabs),
				size: self.derive([browser], ([{ size }]) => size),
				steps: self.derive([browser], ([{ steps }]) => steps),
				dialog: self.derive([browser], ([{ dialog }]) => dialog),
				closed: self.derive([browser], ([{ closed }]) => closed),
				asked: self.derive([browser], ([{ asked }]) => asked),
				watch: async (_args, ctx) => {
					const signedIn = ctx.principal;

					if (signedIn?.kind !== "person" || signedIn.signIn === undefined) {
						throw forbidden("browser: watching needs a sign-in");
					}

					if (await isHidden(runtime.value.host, session, caller)) {
						return { url: null };
					}

					return signIns.urlToken({ signIn: signedIn.signIn, path: viewPath({ session, conversation }) }, ctx);
				},
				take: async ({ asked }, ctx) => {
					const person = ctx.principal;

					if (person?.kind !== "person") {
						throw forbidden("browser: only a person takes control");
					}

					await checkUse(things, device, session, caller, ctx);

					if (asked !== undefined) {
						changeBrowser(name, { asked });
					}

					drive(name, { person: person.person, name: person.name });

					return null;
				},
				handBack: async (_args, ctx) => {
					if (drives(name, ctx.principal)) {
						letGo(name);
					}

					return Promise.resolve(null);
				},
				askControl: async (_args, ctx) => {
					const person = ctx.principal;

					if (person?.kind !== "person") {
						throw forbidden("browser: only a person asks for control");
					}

					await checkUse(things, device, session, caller, ctx);
					askControl(name, { person: person.person, name: person.name });

					return null;
				},
				answerAsker: async ({ person, give }, ctx) => {
					if (!drives(name, ctx.principal)) {
						throw forbidden("browser: someone else has control");
					}

					answerAsker(name, person, give);

					return Promise.resolve(null);
				},
				act: async (act, ctx) => {
					await checkUse(things, device, session, caller, ctx);

					if (!drives(name, ctx.principal) && !(act.action === "open" && (await isFree(name)))) {
						throw forbidden("browser: take control first");
					}

					await actIn(name, act, {
						...(await launch(ctx)),
						// The window is a browser started anew.
						...(act.action === "window" ? { app: chosen.path.value } : {}),
					});

					return null;
				},
				resize: async ({ size }, ctx) => {
					await checkUse(things, device, session, caller, ctx);

					if (browserState(name).driver !== null && !drives(name, ctx.principal)) {
						throw forbidden("browser: someone else has control");
					}

					await resize(name, size);

					return null;
				},
				answerDialog: async ({ accept, text }, ctx) => {
					await checkUse(things, device, session, caller, ctx);
					await answerDialog(name, accept, text);

					return null;
				},
				free: async (_args, ctx) => {
					await untilFree(name, ctx.abortSignal);

					return { size: browserState(name).size, ...(await launch(ctx)) };
				},
				owner: async (_args, ctx) => {
					const { person } = await (await ctx.get(People, {})).owner({}, ctx);

					return { person };
				},
				copySignIns: async ({ request, sites }, ctx) => {
					if (ctx.principal?.kind !== "worker") {
						throw forbidden("browser: only the agents' task copies sign-ins");
					}

					if (!(await ownerAllowed(request as RequestId, ctx))) {
						throw forbidden("browser: the device's owner didn't allow copying their sign-ins");
					}

					const { from, cookies } = await cookiesFor(sites);
					const copied = await addCookies(name, cookies, await launch(ctx));

					return { copied, from };
				},
				did: async (step, ctx) => {
					if (ctx.principal?.kind !== "worker") {
						throw forbidden("browser: only an agent tells its steps");
					}

					addStep(name, step);

					if (step.kind === "close") {
						browserClosed(name, true);
					}

					return Promise.resolve(null);
				},
				asks: async ({ request }, ctx) => {
					if (ctx.principal?.kind !== "worker") {
						throw forbidden("browser: only an agent asks for a person");
					}

					changeBrowser(name, { asked: request });

					return Promise.resolve(null);
				},
			};
		},
		{ admit: admitPresent },
	);
}

function servePageOpener(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		PageOpener,
		({ session, conversation }, principal, _admitted, self) => {
			const name = browserName({ session, conversation });
			const things = self.get(Things, {});
			const device = self.get(OneThing, { kind: ThisDevice.name });
			const chosen = self.get(ChosenApp, {});

			return {
				open: async ({ url }, ctx) => {
					const person = ctx.principal;

					if (person?.kind !== "person") {
						throw forbidden("browser: only a person opens a page for themself");
					}

					await checkUse(things, device, session, callerOfPrincipal(principal), ctx);

					if (browserState(name).driver !== null && !drives(name, person)) {
						throw forbidden("browser: someone else has control");
					}

					drive(name, { person: person.person, name: person.name });
					await actIn(name, { action: "open", url }, await launchOf(session, name, chosen.path.value, ctx));

					return null;
				},
			};
		},
		{ admit: admitPresent },
	);
}

/** How browser `browser` of session `session` starts: with its sign-ins, in the app `chosen` when it started. */
async function launchOf(
	session: SessionId,
	browser: string,
	chosen: string | null,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<Launch> {
	return { signIns: await signInsOf(session, ctx), app: await appOf(browser, chosen) };
}

/** Whether This device's owner said yes to `request`. */
async function ownerAllowed(request: RequestId, ctx: Ctx<PiRoamPrincipal>): Promise<boolean> {
	const outcome = (await ctx.get(RequestOutcomeOf, { request })).outcome.value;
	const { person: owner } = await (await ctx.get(People, {})).owner({}, ctx);

	return (
		outcome.kind === "resolved" &&
		outcome.answers.some(({ person, answer }) => person === owner && (answer as { allow?: unknown }).allow === true)
	);
}

function serveViewSocket(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, browserPlugin.id("view-socket"), (self) => {
		const runtime = self.registry(ServerRuntime);

		self.contribute(Http, {
			sockets: {
				[`${VIEW_PATH}/:session/:conversation`]: async (socket, request, ctx) => {
					const page = socket as unknown as PageSocket;
					const { params: owner } = request;
					// The socket's context carries the sign-in its single-use address was issued for.
					const person = ctx.principal as PiRoamPrincipal | undefined;

					if (!isOwner(owner) || person?.kind !== "person") {
						page.close(CLOSE_GONE, "gone");

						return;
					}

					const { session } = owner;
					const caller = callerOfPrincipal(person);

					if (await isHidden(runtime.value.host, session, caller)) {
						page.close(CLOSE_GONE, "hidden");

						return;
					}

					// A Viewer's page stops soon after the switch turns.
					const checking = setInterval(() => {
						void isHidden(runtime.value.host, session, caller).then((is) => {
							if (is) {
								page.close(CLOSE_GONE, "hidden");
							}
						});
					}, HIDDEN_CHECK_MS);

					const name = browserName(owner);
					const stopViewing = viewBrowser(name, person.person);

					page.once("close", () => {
						clearInterval(checking);
						stopViewing();
					});

					await relay(page, name, () => drives(name, person));
				},
			},
		});
	});
}

function viewPath({ session, conversation }: BrowserOwner): string {
	return `${VIEW_PATH}/${encodeURIComponent(session)}/${conversation}`;
}

function drives(browser: string, principal: PiRoamPrincipal | undefined): boolean {
	return principal?.kind === "person" && browserState(browser).driver?.person === principal.person;
}

/** Whether a page may be opened without control: no one drives the browser and none runs, so no agent uses it. */
async function isFree(browser: string): Promise<boolean> {
	return browserState(browser).driver === null && !(await isRunning(browser));
}

function isOwner(owner: { readonly session?: string; readonly conversation?: string }): owner is BrowserOwner {
	return (
		checkValue(SessionId, owner.session) === undefined &&
		checkValue(ConversationKey, owner.conversation) === undefined
	);
}

/** Whether the live page is hidden from `caller`: a Viewer, who may not send in `session`, while the switch is off. */
async function isHidden(
	host: Pick<Host<PiRoamPrincipal>, "root">,
	session: SessionId,
	caller: Caller,
): Promise<boolean> {
	return host.root(async (ctx) => {
		const access = await ctx.get(SessionAccess, { session, callerKey: callerKeyOf(caller) });

		return access.answer.value?.ticks.includes("send") !== true && !(await shownToViewers(session, ctx));
	}, BACKGROUND_CONTEXT);
}

/** Refuses `caller` unless the machine rule lets them use This device in `session`. */
async function checkUse(
	things: Reference<typeof Things>,
	device: Reference<typeof OneThing>,
	session: SessionId,
	caller: Caller,
	ctx: Ctx,
): Promise<void> {
	const machine = device.thing.value;
	checkMachine(machine, caller, await machineAnswer(things, session, machine, caller, ctx));
}

const PRESENT: Admission<Record<string, never>> = allow({});
const NOT_HERE: Admission<never> = deny("browser: not present in this session");

/** Admits a person or an agent present in session `session`. */
function admitPresent(
	{ session }: { readonly session: SessionId },
	principal: PiRoamPrincipal,
	self: AdmitSelf,
): Watchable<Admission<Record<string, never>>> {
	const answers = givesTo(self, session, callerOfPrincipal(principal));

	return self.derive([answers], ([given]) => (Object.hasOwn(given, session) ? PRESENT : NOT_HERE));
}
