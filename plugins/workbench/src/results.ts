// What each run of the bench finds out. The bench process writes them, the thing keeps them and the page shows them.
import { arr, bool, int, num, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";

export const Look = oneOf("light", "dark", "phone", "viewer");

export type Look = Static<typeof Look>;

/** A picture, kept apart from the results under its id. */
export const Shot = obj({
	id: str(),
	title: str(),
	look: Look,
	width: int({ min: 1 }),
	height: int({ min: 1 }),
});

export type Shot = Static<typeof Shot>;

/** `refused`: a Viewer pressed `label` and read `text`. `nothing`: it did nothing for them, and something for the owner. */
export const Problem = obj({
	kind: oneOf("server", "page", "refused", "nothing"),
	text: str({ max: 4000 }),
	label: opt(str()),
	/** The file and line in the plugin's folder. */
	at: opt(str()),
});

export type Problem = Static<typeof Problem>;

export const Compared = obj({
	mockup: str({ min: 1, max: 200 }),
	parts: int({ min: 1 }),
	differ: int({ min: 0 }),
	about: str({ max: 2000 }),
});

export type Compared = Static<typeof Compared>;

export const TryResult = obj({ shots: arr(Shot), problems: arr(Problem), compared: opt(Compared) });

export type TryResult = Static<typeof TryResult>;

/** One kind of thing or table, with what the old version saved of it and what the new one opened. */
export const Kept = obj({
	name: str(),
	saved: int({ min: 0 }),
	opened: int({ min: 0 }),
	/** How many read the same as before. Undefined for what has no values to read. */
	same: opt(int({ min: 0 })),
});

export type Kept = Static<typeof Kept>;

export const UpdateResult = obj({
	from: obj({ version: str(), source: oneOf("installed", "git", "folder"), name: str() }),
	to: obj({ version: str() }),
	kept: arr(Kept),
	/** What the old version couldn't do in the test Pi, so nothing was learned. */
	untried: opt(str({ max: 4000 })),
	errors: arr(str({ max: 4000 })),
	/** The shape changed while its version stayed: what, and the version both have. */
	sameVersion: arr(obj({ name: str(), version: int() })),
	/** The lines of the contract that changed, as git shows them. */
	diff: arr(str()),
	freshErrors: arr(str({ max: 4000 })),
	ms: int({ min: 0 }),
});

export type UpdateResult = Static<typeof UpdateResult>;

export const Ask = obj({
	ask: str({ min: 1, max: 1000 }),
	/** The tools that have to be called, by their short names. */
	uses: arr(str({ min: 1, max: 100 }), { max: 10 }),
	avoids: opt(arr(str({ min: 1, max: 100 }), { max: 10 })),
	/** A word the answer has to have. */
	says: opt(str({ min: 1, max: 200 })),
});

export type Ask = Static<typeof Ask>;

export const Model = obj({ provider: str(), model: str() });

export const Answer = obj({
	right: bool(),
	used: arr(str()),
	said: str({ max: 4000 }),
	error: opt(str({ max: 2000 })),
	cost: num(),
});

export type Answer = Static<typeof Answer>;

/**
 * What Pi Roam leaves out when an agent asks for a plugin's tools, as they take more than `limit` characters:
 * `shorter` leaves out the notes on parameters, `names` shows nothing of how to call them.
 */
export const Cut = obj({ characters: int(), limit: int(), shown: oneOf("shorter", "names"), tools: arr(str()) });

export const AgentsResult = obj({
	models: arr(str()),
	asks: arr(Ask),
	/** By request, then by model. */
	answers: arr(arr(Answer)),
	cut: opt(Cut),
	/** What an agent reads about the plugin's tools. */
	reads: str({ max: 40_000 }),
});

export type AgentsResult = Static<typeof AgentsResult>;

export const CheckName = oneOf("update", "tests", "version", "types", "check", "phone", "pictures", "mention");

export type CheckName = Static<typeof CheckName>;

export const Check = obj({
	name: CheckName,
	state: oneOf("done", "missing", "untried"),
	/** The files, versions or words it is about. */
	about: arr(str({ max: 4000 })),
});

export type Check = Static<typeof Check>;

export const ShipResult = obj({
	from: str(),
	to: str(),
	before: opt(Shot),
	beforeFailed: opt(str({ max: 4000 })),
	after: opt(Shot),
	checks: arr(Check),
});

export type ShipResult = Static<typeof ShipResult>;

export const Tried = obj({
	name: str(),
	title: str(),
	state: oneOf("works", "needs", "untried"),
	step: opt(oneOf("start", "update", "page", "types")),
	text: opt(str({ max: 4000 })),
});

export type Tried = Static<typeof Tried>;

export const RoamResult = obj({ now: str(), next: str(), plugins: arr(Tried) });

export type RoamResult = Static<typeof RoamResult>;

export const Part = obj({
	id: int(),
	x: num(),
	y: num(),
	width: num(),
	height: num(),
	text: str(),
	/** The folder of the plugin that draws it. */
	plugin: str(),
	file: str(),
	line: int(),
	/** What Pi Roam calls the places it stands in, the nearest first. */
	slots: arr(str()),
	/** The id its plugin put it there with. */
	by: opt(str()),
});

export type Part = Static<typeof Part>;

/** What the test Pi's page shows now. */
export const Screen = obj({ image: str(), width: int(), height: int(), parts: arr(Part) });

export type Screen = Static<typeof Screen>;
