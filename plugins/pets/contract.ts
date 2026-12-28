// What the facets share: a person's pets, any pet's look, who else is in a session with theirs, the agents' hatchery,
// and how a person wants their pets to behave.
import {
	arr,
	bool,
	int,
	method,
	nul,
	obj,
	oneOf,
	PersonId,
	Server,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { petsPlugin } from "./plugin.ts";
import { Pet } from "./src/pet.ts";

const PetId = str({ min: 1, max: 100 });

/** The members of an `Owned`. */
export const OWNED = {
	id: PetId,
	pet: Pet,
	/** What it looks after; everything else belongs to the first pet without a place. */
	place: union([WorkspaceId, nul()]),
};

const Owned = obj(OWNED);

/** One of a person's pets. */
export type Owned = Static<typeof Owned>;

/** The person's own pets, the oldest first. */
export const Mine = petsPlugin.remote("mine", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: { pets: whileFollowed(arr(Owned)) },
	methods: {
		/** Adds a pet, or changes the one with this id. */
		keep: method(Owned),
		letGo: method(obj({ id: PetId })),
	},
});

/** How the pet with this id looks: somebody's, or one an agent drew. */
export const Look = petsPlugin.remote("look", {
	version: 1,
	params: { id: PetId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: { pet: whileFollowed(union([Pet, nul()])) },
});

export const Visitor = obj({ person: PersonId, name: str(), pet: str() });

/** Somebody else's pet: `pet` is its id, empty for the one everyone starts with. */
export type Visitor = Static<typeof Visitor>;

/** Held by the page of a person who shows a session with others in it and lets their pet meet the others'. */
export const Meeting = petsPlugin.remote(
	"meeting",
	{
		version: 1,
		params: { session: SessionId, pet: str({ max: 100 }) },
		hostAddress: () => Server(),
		admission: obj({ person: PersonId }),
		state: { visitors: arr(Visitor) },
	},
	{ linger: false },
);

/** Where agents draw pets. */
export const Hatchery = petsPlugin.thing("hatchery", {
	version: 1,
	state: {},
	methods: {
		/** Puts a drawn pet where a person can look at it; its id. */
		show: method(obj({ pet: Pet }), str()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: [], atLeast: viewer },
		draw: { label: messages.message("tickDraw"), gives: ["read", "show"], atLeast: viewer, for: "agents" },
	},
	input: obj({}),
	seed: { name: "Pets", input: {} },
});

/** Every session, the last touched first: what works, and what ended. */
export const Sessions = petsPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "everything",
	sort: [{ by: "touchedAt", dir: "desc" }],
});

const Way = oneOf("over", "home", "off");

/** Whether a pet brings something to the message box, tells it from the sidebar, or not at all. */
export type Way = Static<typeof Way>;

export const Questions = petsPlugin.preference<Way>("questions", { version: 1, schema: Way, default: "over" });
export const Finished = petsPlugin.preference<Way>("finished", { version: 1, schema: Way, default: "home" });
export const Failed = petsPlugin.preference<Way>("failed", { version: 1, schema: Way, default: "home" });

/** What pets do when nothing waits. */
export const Free = petsPlugin.preference<"wander" | "still" | "hide">("free", {
	version: 1,
	schema: oneOf("wander", "still", "hide"),
	default: "wander",
});

export const Size = petsPlugin.preference<"small" | "normal" | "large">("size", {
	version: 1,
	schema: oneOf("small", "normal", "large"),
	default: "normal",
});

/** Whether pets meet the ones of other people in the same session. */
export const Meets = petsPlugin.preference<boolean>("meets", { version: 1, schema: bool(), default: true });

const Post = obj({
	pet: str({ max: 100 }),
	/** Lives on the message box instead of the sidebar. */
	over: bool(),
	/** Doesn't walk about. */
	stays: bool(),
});

/** Where a person told a pet to be. */
export type Post = Static<typeof Post>;

export const Posts = petsPlugin.preference<Post[]>("posts", {
	version: 1,
	schema: arr(Post, { max: 20 }),
	default: [],
});

/** Until when pets sleep and bring nothing. */
export const AsleepUntil = petsPlugin.preference<number>("asleep-until", {
	version: 1,
	schema: int({ min: 0 }),
	default: 0,
});

export const PREFERENCES = [Questions, Finished, Failed, Free, Size, Meets, Posts, AsleepUntil] as const;
