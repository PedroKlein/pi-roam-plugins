import {
	arr,
	bool,
	EpochMs,
	GroupId,
	nul,
	num,
	obj,
	oneOf,
	PersonId,
	Server,
	str,
	ThingId,
	union,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { oidcPlugin } from "./plugin.ts";

/** The most providers that work at once. */
export const PROVIDERS_MAX = 16;

/** What keeps a provider of the file from working: found in the file, or at the last sign-in. */
const Problem = union([
	obj({ kind: oneOf("bad-key", "too-many", "no-groups") }),
	obj({ kind: oneOf("no-secret", "same-name"), what: str() }),
]);

const Group = obj({
	/** What the provider calls it. */
	claim: str(),
	name: str(),
	role: union([oneOf("viewer", "participant", "editor", "admin"), nul()]),
	/** Its group in Roam, once someone in it signed in. */
	group: union([GroupId, nul()]),
});

const Provider = obj({
	key: str(),
	title: str(),
	host: str(),
	/** Whether it answered when last asked; `null` until then. */
	answers: union([bool(), nul()]),
	askedAt: union([EpochMs, nul()]),
	problems: arr(Problem),
	people: num(),
	groups: arr(Group),
	/** Whether the server's first owner added an account of it as theirs. */
	linked: bool(),
});

const Setup = obj({
	/**
	 * `none`: there is no file, and Roam's own ways to sign in stay as they are. `held`: it can't be read now, and what
	 * it said before counts. `unreadable`: it can't be read since the server started, so nobody can sign in.
	 */
	file: oneOf("none", "read", "held", "unreadable"),
	providers: arr(Provider),
	hours: num(),
	onlyOwners: bool(),
	/** The person who set the server up: the only one who signs in with the server's own link. */
	owner: union([PersonId, nul()]),
});

/** How people sign in, for the Admins of Global. The file decides it, so there is nothing to change here. */
export const OidcSettings = oidcPlugin.thing("settings", {
	version: 1,
	seed: { name: "OIDC sign-in", input: {} },
	input: obj({}),
	state: { setup: Setup },
	ticks: { read: { label: messages.message("tickRead"), gives: ["setup"] } },
});

/** Whether the providers are the only way in, for every page: Roam's invite and device links don't work then. */
export const OidcMode = oidcPlugin.remote("mode", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { active: bool() },
});

/** What the agents at a place may do on This device, for whoever is there. */
export const AgentsDevice = oidcPlugin.remote("agents-device", {
	version: 1,
	params: { workspace: WorkspaceId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		/** This device, to tell whether a session works there. */
		device: ThingId,
		/** Whether agents lose it once others may write to them. */
		atRisk: bool(),
		/** Whether the agents of this session have lost it. */
		lost: bool(),
	},
});

/** Where a browser keeps, for its tab, the page that a sign-in leads back to. */
export const BACK_KEY = "pedroklein.oidc.back";

/** Where a signed-in owner adds an account at a provider. */
export const LINK_PATH = "/_pi-roam/sign-in/oidc/link";
