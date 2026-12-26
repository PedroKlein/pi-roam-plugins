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
import { callerOfPrincipal, givesTo, Http, OneThing, Things } from "@earendil-works/pi-roam/v1/server";
import { checkMachine, machineAnswer } from "@earendil-works/pi-roam/v1/server/environments";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { BrowserView, TOOL_SWITCHES, ToolsKind, VIEW_PATH } from "./contract.ts";
import { browserPlugin } from "./plugin.ts";
import { driverOf, setDriver, untilFree, watchDriver } from "./src/drivers.ts";
import { CLOSE_AGAIN, type PageSocket, relay, setViewport } from "./src/stream.ts";

// Version 2 added the tab switch: a stored list of switches off keeps the ones still known.
const ToolSwitches = browserPlugin.thingValue(ToolsKind, "switches", {
	...switchesValue(TOOL_SWITCHES),
	version: 2,
	migrate: (old) =>
		Array.isArray(old)
			? old.filter(
					(s): s is (typeof TOOL_SWITCHES)[number] =>
						typeof s === "string" && (TOOL_SWITCHES as readonly string[]).includes(s),
				)
			: [],
});

export default defineFacet((host) => {
	serveToolSwitches(host, ToolsKind, TOOL_SWITCHES, ToolSwitches);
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
			const driver = self.writable(driverOf(session));

			self.open(
				async () =>
					Promise.resolve(
						watchDriver(session, (now) => {
							driver.set(now);
						}),
					),
				(stop) => {
					stop();
				},
			);

			return {
				driver: self.derive([driver], ([now]) =>
					now === null
						? null
						: { name: now.name, you: principal.kind === "person" && now.person === principal.person },
				),
				watch: async (_args, ctx) => {
					const signedIn = ctx.principal;

					if (signedIn?.kind !== "person" || signedIn.signIn === undefined) {
						throw forbidden("browser: watching needs a sign-in");
					}

					return signIns.urlToken({ signIn: signedIn.signIn, path: viewPath(session) }, ctx);
				},
				take: async (_args, ctx) => {
					const person = ctx.principal;

					if (person?.kind !== "person") {
						throw forbidden("browser: only a person takes control");
					}

					await checkUse(things, device, session, caller, ctx);
					setDriver(session, { person: person.person, name: person.name });

					return null;
				},
				handBack: async (_args, ctx) => {
					const person = ctx.principal;

					if (person?.kind === "person" && driverOf(session)?.person === person.person) {
						setDriver(session, null);
					}

					return Promise.resolve(null);
				},
				fit: async ({ width, height }) => {
					await setViewport(session, width, height);

					return null;
				},
				free: async (_args, ctx) => {
					await untilFree(session, ctx.abortSignal);

					return null;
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
						page.close(CLOSE_AGAIN + 1, "gone");

						return;
					}

					const id: string = person.person;

					await relay(page, session, () => driverOf(session)?.person === id);
				},
			},
		});
	});
}

function viewPath(session: SessionId): string {
	return `${VIEW_PATH}/${encodeURIComponent(session)}`;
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
