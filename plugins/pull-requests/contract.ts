// What the facets share: the owner's own pull requests, as GitHub says they stand, and the session each came from.
import {
	arr,
	bool,
	EpochMs,
	int,
	method,
	nul,
	obj,
	oneOf,
	Server,
	SessionId,
	type Static,
	str,
	union,
} from "@earendil-works/pi-roam/v1";
import { pullRequestsPlugin } from "./plugin.ts";

/** How often Pi sends failed checks back by itself before it leaves them to a person. */
export const TRIES_MAX = 2;

const Failed = obj({ name: str(), about: str(), url: str() });

const Comment = obj({ by: str(), where: str(), text: str(), url: str() });

export type Comment = Static<typeof Comment>;

export const Pull = obj({
	url: str(),
	/** `owner/name`. */
	repo: str(),
	number: int(),
	title: str(),
	base: str(),
	branch: str(),
	/** The commit its branch ends in. */
	head: str(),
	isDraft: bool(),
	mergedAt: union([EpochMs, nul()]),
	checks: obj({ failed: arr(Failed), passed: arr(str()), running: int() }),
	conflicts: bool(),
	/** Whether GitHub would merge it now. */
	ready: bool(),
	review: oneOf("none", "asked", "approved", "changes"),
	approvedBy: str(),
	/** The open threads of its review. */
	comments: arr(Comment),
	session: union([obj({ id: SessionId, name: str() }), nul()]),
	/** Whether Pi sends failed checks back by itself, and how often it did since they last passed. */
	auto: bool(),
	tries: int(),
	/** Whether the session is fixing this very commit. */
	fixing: bool(),
});

export type Pull = Static<typeof Pull>;

/** What cleaning up would do with a merged pull request's session. */
export const Leftover = obj({
	url: str(),
	title: str(),
	session: SessionId,
	/** The worktree that goes; `""`: the session works in a folder that stays. */
	worktree: str(),
	/** Why it stays; `none`: it can go. */
	keeps: oneOf("none", "working", "changes", "commits", "shared", "another", "elsewhere"),
});

export type Leftover = Static<typeof Leftover>;

const which = { url: str({ min: 1, max: 500 }) };

export const Now = obj({
	pulls: arr(Pull),
	/** When GitHub last answered; `null`: not yet. */
	lookedAt: union([EpochMs, nul()]),
	/** Why it couldn't be asked; `""` when it could. */
	problem: str(),
});

export type Now = Static<typeof Now>;

/** The pull requests of Pi's owner: `gh` is signed in as them. */
export const PullRequests = pullRequestsPlugin.remote("pulls", {
	version: 1,
	params: {},
	hostAddress: () => Server(),
	admission: obj({}),
	state: { now: Now },
	methods: {
		/** Asks GitHub. `find` also looks for the sessions of those that none is known for, by their branches. */
		look: method(obj({ find: bool() }), nul()),
		/** Asks the session to fix what fails or conflicts, else to go through the open comments. */
		fix: method(obj(which), nul()),
		/** Merges the commit the person saw, and no later one. */
		merge: method(obj({ ...which, head: str({ min: 40, max: 40 }) }), nul()),
		auto: method(obj({ ...which, on: bool() }), nul()),
		leftovers: method(obj({}), arr(Leftover)),
		/** Archives their sessions and removes their worktrees and branches, unless something would be lost. */
		clean: method(obj({ urls: arr(str(), { max: 50 }) }), arr(Leftover)),
	},
});

/** Where a session's worker tells that its agent opened a pull request. */
export const Opened = pullRequestsPlugin.remote("opened", {
	version: 1,
	params: { session: SessionId },
	hostAddress: () => Server(),
	admission: obj({}),
	methods: { opened: method(obj(which), nul()) },
});
