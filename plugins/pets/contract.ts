// What the facets share: a person's pets, any pet's look, who else is in a session with theirs, the agents' hatchery,
// and how a person wants their pets to behave.
import {
	arr,
	bool,
	int,
	method,
	nul,
	num,
	obj,
	oneOf,
	opt,
	PersonId,
	Server,
	Session,
	SessionId,
	type Static,
	str,
	union,
	viewer,
	WorkspaceId,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { messages } from "./messages.ts";
import { petsPlugin } from "./plugin.ts";
import { Nature, Pet, Trick } from "./src/pet.ts";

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
	version: 2,
	params: {},
	hostAddress: () => Server(),
	admission: obj({ person: PersonId }),
	state: {
		pets: whileFollowed(arr(Owned)),
		/** Those that were put away. */
		away: whileFollowed(arr(Owned)),
		/** They never kept one, or let go of all. */
		isNew: whileFollowed(bool()),
	},
	methods: {
		/** Adds a pet, or changes the one with this id, which stays where it is. */
		keep: method(Owned),
		/** Puts a pet away, with everything it is and knows, or brings it back. */
		putAway: method(obj({ id: PetId, isAway: bool() })),
		letGo: method(obj({ id: PetId })),
	},
});

/** How the pet with this id looks: somebody's, or one an agent drew. */
export const Look = petsPlugin.remote("look", {
	version: 2,
	params: { id: PetId },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		pet: whileFollowed(union([Pet, nul()])),
		/** This drawing and the others of the same pet in its session, the newest last; none for a pet somebody kept. */
		looks: whileFollowed(arr(obj({ id: PetId, pet: Pet }))),
	},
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

const Place = oneOf("box", "home", "corner", "sessions", "top", "chat", "around");

/** Where a pet can be told to go: Pi's own parts, or anything up there. */
export type Place = Static<typeof Place>;

const PartNames = arr(str({ min: 1, max: 40 }), { max: 60 });

const Act = obj({
	go: opt(Place),
	/** The name of a trick. */
	trick: opt(str({ min: 1, max: 30 })),
	/** `done` ends what it was told to do for a time. */
	be: opt(oneOf("stay", "free", "asleep", "awake", "done")),
	/** Parts it takes off, until it puts them on again. */
	off: opt(PartNames),
	on: opt(PartNames),
	/** The name of the pet it goes to. */
	visit: opt(str({ min: 1, max: 40 })),
	/** What it talks about with that pet. */
	about: opt(str({ min: 1, max: 200 })),
	/** The name of a trick it no longer does. */
	forget: opt(str({ min: 1, max: 30 })),
	/** For how many seconds it goes on. */
	for: opt(int({ min: 1, max: 12 * 3600 })),
});

/** One thing a pet was told to do. */
export type Act = Static<typeof Act>;

const Busy = obj({ act: Act, until: int({ min: 0 }), next: arr(Act, { max: 8 }) });

/** What a pet was told to do for a time, and what comes after that. */
export type Busy = Static<typeof Busy>;

const Job = obj({
	/** `offer` takes the person to what only they can do; `waits` lists what waits for them. */
	do: oneOf("open", "offer", "waits", "start", "send"),
	/** The words for the session or place. */
	where: opt(str({ max: 200 })),
	message: opt(str({ max: 4000 })),
});

/** Something in Pi that a person wants of their pet. */
export type Job = Static<typeof Job>;

export const Answer = obj({
	say: opt(str({ max: 200 })),
	acts: arr(Act, { max: 8 }),
	/** A trick it just made up. */
	learned: opt(Trick),
	job: opt(Job),
	/** Something to keep in mind from now on. */
	remember: opt(str({ min: 1, max: 160 })),
	/** What it no longer remembers, by place in its memory, from 1. */
	unremember: opt(arr(int({ min: 1, max: 25 }), { max: 25 })),
});

/** What a pet makes of what it was told. */
export type Answer = Static<typeof Answer>;

const Thought = obj({ say: str({ min: 1, max: 120 }), feels: opt(oneOf("happy", "sorry", "curious")) });

/** Something a pet says of what it sees. */
export type Thought = Static<typeof Thought>;

export const Thoughts = arr(Thought, { max: 3 });

const Self = obj({
	name: str({ max: 40 }),
	about: str({ max: 200 }),
	nature: opt(Nature),
	character: opt(str({ max: 500 })),
	/** The only language it speaks; the person's without. */
	language: opt(str({ max: 40 })),
	/** What it remembers. */
	memory: opt(arr(str({ max: 1000 }), { max: 25 })),
	/** How it talks. */
	lines: arr(str({ max: 80 }), { max: 12 }),
});

const Said = obj({ who: oneOf("person", "pet"), text: str({ max: 500 }) });

/** One line of what a person and a pet said to each other. */
export type Said = Static<typeof Said>;

/** The model that plays a pet; the session's own where it is left out or not offered. */
const PLAYED_BY = { model: opt(ModelChoice) };

const Heard = obj({
	...PLAYED_BY,
	text: str({ min: 1, max: 500 }),
	pet: Self,
	tricks: arr(str({ max: 30 }), { max: 40 }),
	/** The names of the pets it can go to. */
	others: arr(str({ max: 40 }), { max: 8 }),
	/** The pet's description, for drawing something it can hold; none when it is a picture. */
	drawing: opt(str({ max: 40_000 })),
	talk: arr(Said, { max: 12 }),
	scene: str({ max: 2000 }),
});

export type Heard = Static<typeof Heard>;

const Mused = obj({ ...PLAYED_BY, pet: Self, scene: str({ max: 2000 }) });

export type Mused = Static<typeof Mused>;

/** One line of what two pets say to each other: `who` is 0 for the one that came, 1 for the other. */
const Banter = obj({ who: int({ min: 0, max: 1 }), say: str({ min: 1, max: 120 }) });

export type Banter = Static<typeof Banter>;

export const Banters = arr(Banter, { max: 6 });

const Met = obj({
	...PLAYED_BY,
	pets: arr(Self, { min: 2, max: 2 }),
	scene: str({ max: 2000 }),
	about: opt(str({ max: 200 })),
});

export type Met = Static<typeof Met>;

/** A session's model, thinking for a person's pet. */
export const Brain = petsPlugin.remote("brain", {
	version: 8,
	params: { session: SessionId },
	hostAddress: ({ session }) => Session({ session }),
	admission: obj({}),
	methods: {
		/** Understands what the person told their pet. */
		hear: method(Heard, Answer),
		/** Says what the pet makes of what goes on in the session. */
		muse: method(Mused, Thoughts),
		/** Writes what two pets say to each other. */
		banter: method(Met, Banters),
	},
	ticks: { send: { gives: ["hear", "muse", "banter"] } },
});

const Way = oneOf("over", "home", "off");

/** Whether a pet brings something to the message box, tells it from the sidebar, or not at all. */
export type Way = Static<typeof Way>;

export const Questions = petsPlugin.preference<Way>("questions", { version: 1, schema: Way, default: "over" });
export const Finished = petsPlugin.preference<Way>("finished", { version: 1, schema: Way, default: "home" });
export const Failed = petsPlugin.preference<Way>("failed", { version: 1, schema: Way, default: "home" });

const FreeTime = oneOf("explore", "wander", "still", "hide");

/** What pets do when nothing waits: go anywhere on the page, or only on their own ground. */
export type FreeTime = Static<typeof FreeTime>;

export const Free = petsPlugin.preference<FreeTime>("free", {
	version: 1,
	schema: FreeTime,
	default: "explore",
});

/** Whether pets say things about the work, for which they ask the session's model now and then. */
export const Thinks = petsPlugin.preference<boolean>("thinks", { version: 1, schema: bool(), default: true });

const HowBig = oneOf("small", "normal", "large");

export type HowBig = Static<typeof HowBig>;

export const Size = petsPlugin.preference<HowBig>("size", { version: 1, schema: HowBig, default: "normal" });

/** Whether pets meet the ones of other people in the same session. */
export const Meets = petsPlugin.preference<boolean>("meets", { version: 1, schema: bool(), default: true });

const Post = obj({
	pet: str({ max: 100 }),
	/** Lives on the message box instead of the sidebar. */
	over: bool(),
	/** Doesn't walk about. */
	stays: bool(),
	/** Where a hand put it, from 0 to 1 of its ground. */
	at: opt(num({ min: 0, max: 1 })),
	/** The parts it took off. */
	without: opt(PartNames),
	busy: opt(Busy),
});

/** Where a person told a pet to be. */
export type Post = Static<typeof Post>;

export const Posts = petsPlugin.preference<Post[]>("posts", {
	version: 1,
	schema: arr(Post, { max: 20 }),
	default: [],
});

const Memory = obj({
	pet: str({ max: 100 }),
	notes: arr(obj({ text: str({ min: 1, max: 160 }), at: int({ min: 0 }) }), { max: 24 }),
	/** Its last talk with another pet. */
	talk: opt(str({ max: 900 })),
});

/** What a pet remembers. */
export type Memory = Static<typeof Memory>;

export const Memories = petsPlugin.preference<Memory[]>("memories", {
	version: 1,
	schema: arr(Memory, { max: 20 }),
	default: [],
});

const Talks = oneOf("silent", "sometimes", "often");

/** How much a pet says by itself. */
export type Talks = Static<typeof Talks>;

const MINUTE = int({ min: 0, max: 1439 });

const Quiet = obj({
	/** Minutes after midnight, past midnight when `to` is the smaller one; only both together count. */
	from: opt(MINUTE),
	to: opt(MINUTE),
	/** All of Saturday and Sunday too. */
	weekends: bool(),
});

/** When a pet sleeps every day. */
export type Quiet = Static<typeof Quiet>;

const Language = oneOf("pt", "en", "es", "de", "fr");

export type Language = Static<typeof Language>;

const Setup = obj({
	pet: str({ max: 100 }),
	/** Plays it: chats, remarks, talks with other pets. */
	model: opt(ModelChoice),
	/** Draws it, when it is to change. */
	artist: opt(ModelChoice),
	language: opt(Language),
	talks: opt(Talks),
	questions: opt(Way),
	finished: opt(Way),
	failed: opt(Way),
	free: opt(FreeTime),
	size: opt(HowBig),
	quiet: opt(Quiet),
	/** Somebody woke it in its quiet hours, until these end. */
	awakeUntil: opt(int({ min: 0 })),
});

/** What a person set for one pet; what is left out follows the settings for all pets. */
export type Setup = Static<typeof Setup>;

export const Setups = petsPlugin.preference<Setup[]>("setups", {
	version: 1,
	schema: arr(Setup, { max: 20 }),
	default: [],
});

/** Until when pets sleep and bring nothing. */
export const AsleepUntil = petsPlugin.preference<number>("asleep-until", {
	version: 1,
	schema: int({ min: 0 }),
	default: 0,
});

export const PREFERENCES = [
	Questions,
	Finished,
	Failed,
	Free,
	Thinks,
	Size,
	Meets,
	Posts,
	Memories,
	Setups,
	AsleepUntil,
] as const;
