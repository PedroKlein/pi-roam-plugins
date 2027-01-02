// The owner's pull requests on the server: asks GitHub, knows which session each came from, and wakes it.
import {
	allow,
	arr,
	BACKGROUND_CONTEXT,
	bool,
	type Context,
	constant,
	contribute,
	deny,
	EpochMs,
	epochNow,
	eq,
	type FacetHost,
	int,
	invalid,
	method,
	nul,
	obj,
	type PiRoamPrincipal,
	query,
	reportError,
	SessionId,
	type Static,
	str,
	untilAborted,
} from "@earendil-works/pi-roam/v1";
import { admitOwner, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { Leftover, Now, Opened, type Pull, PullRequests, TRIES_MAX } from "../contract.ts";
import { pullRequestsPlugin } from "../plugin.ts";
import { commentsText, fixText } from "./asking.ts";
import { mergeOnGitHub, type OnGitHub, pullsOn, signedIn } from "./github.ts";
import { archive, folderOf, isBusy, nameOf, openSessions, type ServerCtx, tell } from "./sessions.ts";
import { checkedOut, keepsIn, remove, type Worktree, worktreeOf } from "./worktree.ts";

const EVERY_MS = 60_000;
const LINKS_MAX = 1000;
/** How long a session may take to start on what it was asked. */
const STARTS_IN_MS = 60_000;
/** GitHub may list a new pull request a little late. */
const LISTED_IN_MS = 10 * 60_000;

const NOTHING_YET: Now = { pulls: [], lookedAt: null, problem: "" };

const Columns = {
	url: str(),
	session: SessionId,
	at: EpochMs,
	auto: bool(),
	tries: int(),
	/** The commit it was last asked to fix. */
	asked: str(),
	askedAt: int(),
	/** Merged or closed: nothing more to watch. */
	done: bool(),
};

const Links = pullRequestsPlugin.table("links", { version: 1, columns: Columns, key: ["url"] });

type Link = Static<ReturnType<typeof obj<typeof Columns>>>;

const Url = obj({ url: str() });

export const Store = pullRequestsPlugin.local("store", {
	version: 1,
	params: {},
	members: {
		now: Now,
		link: method(obj({ url: str(), session: SessionId }), nul()),
		forget: method(obj({ session: SessionId }), nul()),
		look: method(obj({ find: bool() }), nul()),
		/** Whether one that came from a session is still open. */
		watches: method(obj({}), bool()),
		fix: method(Url, nul()),
		merge: method(obj({ url: str(), head: str() }), nul()),
		auto: method(obj({ url: str(), on: bool() }), nul()),
		leftovers: method(obj({}), arr(Leftover)),
		clean: method(obj({ urls: arr(str()) }), arr(Leftover)),
	},
});

export function servePulls(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Store, (_params, self) => {
		const links = self.table(Links);
		const runtime = self.registry(ServerRuntime);
		const now = self.writable(NOTHING_YET);
		let onGitHub = new Map<string, OnGitHub>();
		let looking: Promise<void> | undefined;

		const asServer = async <T>(work: (ctx: ServerCtx) => Promise<T>, context: Context): Promise<T> =>
			runtime.value.host.root(work, context);

		const linksNow = async (ctx: Context): Promise<readonly Link[]> =>
			self.tx(async (tx) => (await tx.page(links, query(Links), LINKS_MAX)).items, ctx);

		const change = async (url: string, next: Partial<Link>, ctx: Context) =>
			self.tx(async (tx) => {
				tx.update(links, { url }, next);

				return Promise.resolve();
			}, ctx);

		const addLink = async (url: string, session: SessionId, ctx: Context) =>
			self.tx(async (tx) => {
				const known = await tx.get(links, { url });

				if (known?.session !== session) {
					tx.put(links, {
						url,
						session,
						at: epochNow(),
						auto: known?.auto ?? false,
						tries: 0,
						asked: "",
						askedAt: 0,
						done: false,
					});
				}
			}, ctx);

		/** Tells the page how things stand, from what GitHub last said and what is kept. */
		const show = async (ctx: ServerCtx): Promise<readonly Pull[]> => {
			const kept = new Map((await linksNow(ctx)).map((link) => [link.url, link]));

			const pulls = await Promise.all(
				[...onGitHub.values()].map(async ({ way: _way, ...pull }): Promise<Pull> => {
					const link = kept.get(pull.url);
					const name = link === undefined ? undefined : await nameOf(link.session, ctx);

					return {
						...pull,
						session: link === undefined || name === undefined ? null : { id: link.session, name },
						auto: link?.auto ?? false,
						tries: link?.tries ?? 0,
						fixing: link !== undefined && name !== undefined && (await isFixing(link, pull.head, ctx)),
					};
				}),
			);

			const shown = pulls.filter(({ mergedAt, session }) => mergedAt === null || session !== null);
			now.set({ ...now.value, pulls: shown });

			return shown;
		};

		const ask = async (url: string, tries: number, ctx: ServerCtx): Promise<void> => {
			const pull = (await show(ctx)).find((each) => each.url === url);

			const session = pull?.session ?? null;

			if (pull === undefined || session === null) {
				throw invalid("args", "No open session opened that pull request.");
			}

			const isBroken = pull.checks.failed.length > 0 || pull.conflicts;

			if (pull.fixing || (!isBroken && pull.comments.length === 0)) {
				return;
			}

			const askedAt = epochNow();
			await tell(session.id, isBroken ? fixText(pull) : commentsText(pull), `fix:${url}:${String(askedAt)}`, ctx);
			await change(url, { asked: pull.head, askedAt, tries }, ctx);
			await show(ctx);
		};

		/** Sends back what failed where a person switched that on, and forgets the tries once all passed. */
		const followUp = async (pull: Pull, ctx: ServerCtx): Promise<void> => {
			const { url, checks, conflicts, auto, tries, session, mergedAt } = pull;
			const isBroken = checks.failed.length > 0 || conflicts;

			if (session === null || mergedAt !== null || checks.running > 0) {
				return;
			}

			if (!isBroken && tries > 0) {
				await change(url, { tries: 0 }, ctx);
				await show(ctx);
			} else if (isBroken && auto && tries < TRIES_MAX) {
				await ask(url, tries + 1, ctx);
			}
		};

		const findSessions = async (ctx: ServerCtx): Promise<void> => {
			const kept = new Set((await linksNow(ctx)).map(({ url }) => url));
			const loose = [...onGitHub.values()].filter(({ url, mergedAt }) => mergedAt === null && !kept.has(url));

			if (loose.length === 0) {
				return;
			}

			const sessions = await openSessions(runtime.value, ctx);

			const branches = await Promise.all(
				sessions.map(async (session) => {
					const folder = await folderOf(session, ctx);

					return folder === undefined ? undefined : checkedOut(folder);
				}),
			);

			for (const { url, repo, branch } of loose) {
				const at = branches.indexOf(`${new URL(url).host}/${repo}:${branch}`.toLowerCase());
				const session = sessions[at];

				if (session !== undefined) {
					await addLink(url, session, ctx);
				}
			}
		};

		const look = async (find: boolean, ctx: ServerCtx): Promise<void> => {
			try {
				const hosts = await signedIn();
				const answers = await Promise.allSettled(hosts.map(pullsOn));
				const pulls = answers.flatMap((answer) => (answer.status === "fulfilled" ? answer.value : []));
				const failed = answers.find((answer) => answer.status === "rejected");

				if (pulls.length === 0 && failed !== undefined) {
					throw failed.reason;
				}

				onGitHub = new Map(pulls.map((pull) => [pull.url, pull]));
				const reached = new Set(hosts.filter((_host, at) => answers[at]?.status === "fulfilled"));

				for (const { url, at, done } of await linksNow(ctx)) {
					const pull = onGitHub.get(url);
					const isOver = pull === undefined ? at < Date.now() - LISTED_IN_MS : pull.mergedAt !== null;

					if (isOver !== done && reached.has(new URL(url).host)) {
						await change(url, { done: isOver }, ctx);
					}
				}

				if (find) {
					await findSessions(ctx);
				}

				now.set({
					...now.value,
					lookedAt: epochNow(),
					problem: failed === undefined ? "" : wordsOf(failed.reason),
				});
			} catch (error) {
				now.set({ ...now.value, problem: wordsOf(error) });

				return;
			}

			for (const pull of await show(ctx)) {
				await followUp(pull, ctx).catch((error: unknown) => {
					reportError("pull-requests: sending back what failed", error, ctx);
				});
			}
		};

		const leftoverOf = async (pull: Pull, ctx: ServerCtx): Promise<[Leftover, Worktree | undefined] | undefined> => {
			const { url, title, head, number, session } = pull;

			if (session === null || pull.mergedAt === null) {
				return undefined;
			}

			const folder = await folderOf(session.id, ctx);
			const tree = folder === undefined ? undefined : await worktreeOf(folder);

			const keeps = async (): Promise<Leftover["keeps"]> => {
				if (now.value.pulls.some((other) => other.session?.id === session.id && other.mergedAt === null)) {
					return "another";
				}

				if (await isBusy(session.id, ctx)) {
					return "working";
				}

				if (folder === undefined) {
					return "elsewhere";
				}

				if (tree === undefined) {
					return "none";
				}

				return (await isShared(tree, session.id, ctx)) ? "shared" : keepsIn(tree, { head, number });
			};

			return [{ url, title, session: session.id, worktree: tree?.folder ?? "", keeps: await keeps() }, tree];
		};

		const isShared = async ({ folder }: Worktree, own: SessionId, ctx: ServerCtx): Promise<boolean> => {
			const others = (await openSessions(runtime.value, ctx)).filter((session) => session !== own);
			const folders = await Promise.all(others.map(async (session) => folderOf(session, ctx)));

			return folders.some((other) => other === folder || other?.startsWith(`${folder}/`) === true);
		};

		return {
			now: self.derive([now], ([value]) => value),
			link: async ({ url, session }, ctx) => {
				await addLink(url, session, ctx);

				return null;
			},
			forget: async ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(links, (row) => eq(row.session, session));

					return Promise.resolve(null);
				}, ctx),
			look: async ({ find }) => {
				looking ??= asServer(async (ctx) => look(find, ctx), BACKGROUND_CONTEXT).finally(() => {
					looking = undefined;
				});

				await looking;

				return null;
			},
			watches: async (_args, ctx) => (await linksNow(ctx)).some(({ done }) => !done),
			fix: async ({ url }, context) => {
				await asServer(async (ctx) => ask(url, 0, ctx), context);

				return null;
			},
			merge: async ({ url, head }, context) => {
				const pull = onGitHub.get(url);

				if (pull?.mergedAt !== null) {
					throw invalid("args", "That pull request isn't open any more.");
				}

				await mergeOnGitHub(pull, head).catch((error: unknown) => {
					throw invalid("args", wordsOf(error));
				});

				await asServer(async (ctx) => look(false, ctx), context);

				return null;
			},
			auto: async ({ url, on }, context) => {
				await change(url, { auto: on, tries: 0 }, context);

				await asServer(async (ctx) => {
					const pull = (await show(ctx)).find((each) => each.url === url);

					if (pull !== undefined) {
						await followUp(pull, ctx);
					}
				}, context);

				return null;
			},
			leftovers: async (_args, context) =>
				asServer(async (ctx) => {
					const all = await Promise.all((await show(ctx)).map(async (pull) => leftoverOf(pull, ctx)));

					return all.flatMap((each) => (each === undefined ? [] : [each[0]]));
				}, context),
			clean: async ({ urls }, context) =>
				asServer(async (ctx) => {
					const kept: Leftover[] = [];

					for (const pull of (await show(ctx)).filter(({ url }) => urls.includes(url))) {
						const [leftover, tree] = (await leftoverOf(pull, ctx)) ?? [];

						if (leftover !== undefined && leftover.keeps !== "none") {
							kept.push(leftover);
						} else if (leftover !== undefined) {
							await archive(leftover.session, ctx);

							if (tree !== undefined) {
								await remove(tree, pull.head);
							}
						}
					}

					await show(ctx);

					return kept;
				}, context),
		};
	});

	contribute(host, pullRequestsPlugin.id("keep"), (self) => {
		const store = self.get(Store, {});

		self.contribute(SessionRemoved, async (session, ctx) => {
			await store.forget({ session }, ctx);
		});

		self.onLive(async (ctx) => {
			const look = async () => {
				if (await store.watches({}, ctx)) {
					await store.look({ find: false }, ctx);
				}
			};

			const timer = setInterval(() => {
				look().catch((error: unknown) => {
					if (ctx.abortSignal?.aborted !== true) {
						reportError("pull-requests: looking", error, ctx);
					}
				});
			}, EVERY_MS);

			try {
				await store.now.watch(ctx);
				await untilAborted(ctx);
			} finally {
				clearInterval(timer);
			}
		});
	});

	host.serve(
		PullRequests,
		(_params, _principal, _admitted, self) => {
			const store = self.get(Store, {});

			return {
				now: store.now,
				look: async (how, ctx) => store.look(how, ctx),
				fix: async (which, ctx) => store.fix(which, ctx),
				merge: async (which, ctx) => store.merge(which, ctx),
				auto: async (which, ctx) => store.auto(which, ctx),
				leftovers: async (_args, ctx) => store.leftovers({}, ctx),
				clean: async (which, ctx) => store.clean(which, ctx),
			};
		},
		{ admit: admitOwner },
	);

	host.serve(
		Opened,
		({ session }, _principal, _admitted, self) => {
			const store = self.get(Store, {});

			return {
				opened: async ({ url }, ctx) => {
					await store.link({ url, session }, ctx);
					await store.look({ find: false }, ctx);

					return null;
				},
			};
		},
		{
			admit: ({ session }, principal) =>
				constant(
					principal.kind === "worker" && principal.session === session ? allow({}) : deny("the session's own"),
				),
		},
	);
}

/** Whether the session works on `head`, or was just asked to. */
async function isFixing({ session, asked, askedAt }: Link, head: string, ctx: ServerCtx): Promise<boolean> {
	return asked === head && (askedAt > Date.now() - STARTS_IN_MS || (await isBusy(session, ctx)));
}

function wordsOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}
