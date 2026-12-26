// The plugin on the server: the tool switches' stored value, `BrowserView` for the people and agents present in a
// session, and the view socket (`/x/pedroklein.browser/view/<session>`) that relays the session's live browser to a
// page. Taking control needs Use on This device, the machine the browser runs on; watching needs only presence.
import {
	type Admission,
	type AdmitSelf,
	allow,
	type Caller,
	type Ctx,
	checkValue,
	contribute,
	defineFacet,
	deny,
	type FacetHost,
	forbidden,
	type PiRoamPrincipal,
	type Reference,
	SessionId,
	type Watchable,
} from "@earendil-works/pi-roam/v1";
import { ThisDevice } from "@earendil-works/pi-roam/v1/environments";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import {
	callerOfPrincipal,
	givesTo,
	Http,
	OneThing,
	serveRequestTypes,
	Things,
} from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { BrowserView, HandOff, TOOL_SWITCHES, ToolsKind, VIEW_PATH } from "./contract.ts";
import { browserPlugin } from "./plugin.ts";
import { actIn, resize } from "./src/acting.ts";
import { addStep, browserClosed, browserState, changeBrowser, untilFree, watchBrowser } from "./src/browsers.ts";
import { answerDialog, isRunning } from "./src/local-browser.ts";
import { CLOSE_GONE, type PageSocket, relay } from "./src/stream.ts";

// Version 2 added the tab switch, version 3 the dialog switch, version 4 the hand-off switch, version 5 the
// switches to inspect and to use more of a page: a stored list of switches off keeps the ones still known.
const ToolSwitches = browserPlugin.thingValue(ToolsKind, "switches", {
	...switchesValue(TOOL_SWITCHES),
	version: 5,
	migrate: (old) =>
		Array.isArray(old)
			? old.filter(
					(s): s is (typeof TOOL_SWITCHES)[number] =>
						typeof s === "string" && (TOOL_SWITCHES as readonly string[]).includes(s),
				)
			: [],
});

export default defineFacet((host, self) => {
	serveToolSwitches(host, ToolsKind, TOOL_SWITCHES, ToolSwitches);
	serveRequestTypes(self, [HandOff]);
	serveView(host);
	serveViewSocket(host);
});

function serveView(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(
		BrowserView,
		({ session }, principal, _admitted, self) => {
			const caller = callerOfPrincipal(principal);
			const things = self.get(Things, {});
			const device = self.get(OneThing, { kind: ThisDevice.name });
			const signIns = self.get(SignIns, {});
			const browser = self.writable(browserState(session));

			self.open(
				async () =>
					Promise.resolve(
						watchBrowser(session, (now) => {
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

					return signIns.urlToken({ signIn: signedIn.signIn, path: viewPath(session) }, ctx);
				},
				take: async ({ asked }, ctx) => {
					const person = ctx.principal;

					if (person?.kind !== "person") {
						throw forbidden("browser: only a person takes control");
					}

					await checkUse(things, device, session, caller, ctx);

					changeBrowser(session, {
						driver: { person: person.person, name: person.name },
						...(asked === undefined ? {} : { asked }),
					});

					return null;
				},
				handBack: async (_args, ctx) => {
					if (drives(session, ctx.principal)) {
						changeBrowser(session, { driver: null });
					}

					return Promise.resolve(null);
				},
				act: async (act, ctx) => {
					await checkUse(things, device, session, caller, ctx);

					if (!drives(session, ctx.principal) && !(act.action === "open" && (await isFree(session)))) {
						throw forbidden("browser: take control first");
					}

					await actIn(session, act);

					return null;
				},
				resize: async ({ size }, ctx) => {
					await checkUse(things, device, session, caller, ctx);

					if (browserState(session).driver !== null && !drives(session, ctx.principal)) {
						throw forbidden("browser: someone else has control");
					}

					await resize(session, size);

					return null;
				},
				answerDialog: async ({ accept, text }, ctx) => {
					await checkUse(things, device, session, caller, ctx);
					await answerDialog(session, accept, text);

					return null;
				},
				free: async (_args, ctx) => {
					await untilFree(session, ctx.abortSignal);

					return { size: browserState(session).size };
				},
				did: async (step, ctx) => {
					if (ctx.principal?.kind !== "worker") {
						throw forbidden("browser: only an agent tells its steps");
					}

					addStep(session, step);

					if (step.kind === "close") {
						browserClosed(session, true);
					}

					return Promise.resolve(null);
				},
				asks: async ({ request }, ctx) => {
					if (ctx.principal?.kind !== "worker") {
						throw forbidden("browser: only an agent asks for a person");
					}

					changeBrowser(session, { asked: request });

					return Promise.resolve(null);
				},
			};
		},
		{ admit: admitPresent },
	);
}

function serveViewSocket(host: FacetHost<PiRoamPrincipal>): void {
	contribute(host, browserPlugin.id("view-socket"), (self) => {
		self.contribute(Http, {
			sockets: {
				[`${VIEW_PATH}/:session`]: async (socket, request, ctx) => {
					const page = socket as unknown as PageSocket;
					const session = request.params["session"] ?? "";
					// The socket's context carries the sign-in its single-use address was issued for.
					const person = ctx.principal as PiRoamPrincipal | undefined;

					if (checkValue(SessionId, session) !== undefined || person?.kind !== "person") {
						page.close(CLOSE_GONE, "gone");

						return;
					}

					await relay(page, session, () => drives(session, person));
				},
			},
		});
	});
}

function viewPath(session: SessionId): string {
	return `${VIEW_PATH}/${encodeURIComponent(session)}`;
}

function drives(session: string, principal: PiRoamPrincipal | undefined): boolean {
	return principal?.kind === "person" && browserState(session).driver?.person === principal.person;
}

/** Whether a page may be opened without control: no one drives the browser and none runs, so no agent uses it. */
async function isFree(session: string): Promise<boolean> {
	return browserState(session).driver === null && !(await isRunning(session));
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
