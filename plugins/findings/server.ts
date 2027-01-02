// The plugin on the server: the reviews, a value per thing, and what is kept about their repos.
import {
	defineFacet,
	epochNow,
	forbidden,
	invalid,
	isChordError,
	Request,
	reportError,
} from "@earendil-works/pi-roam/v1";
import { People, raiseAsServer, serveRequestTypes, Things, thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Finding, Review, ReviewKind, ToChoose } from "./contract.ts";
import { findingsPlugin } from "./plugin.ts";
import { postReply, postReview } from "./src/github.ts";
import { EMPTY, Memories, serveMemories } from "./src/memory.ts";
import {
	chosen,
	fixed,
	leftOf,
	open,
	posted,
	reported,
	settled,
	toPost,
	toSay,
	underWay,
	worthFixing,
} from "./src/review.ts";

const ReviewValue = findingsPlugin.thingValue(ReviewKind, "state", {
	version: 2,
	migrate: (old) => old as Review,
	schema: Review,
	empty: { about: "", repo: "unknown", mode: "fix", round: 1, told: false, done: false, findings: [] },
});

export default defineFacet((host, facet) => {
	serveRequestTypes(facet, [ToChoose]);
	serveMemories(host);

	thingServer(host, ReviewKind, {
		values: [ReviewValue],
		making: async ({ thing, input }, ctx) => {
			await ReviewValue.start(thing, { ...input, round: 1, told: false, done: false, findings: [] }, ctx);
		},
		implement: ({ thing, workspace, caller, self }) => {
			const review = ReviewValue.at(self, thing);
			const memories = self.get(Memories, {});
			type Context = Parameters<typeof review.update>[1];

			const memory = self.derive(
				[
					self.liveQuery(
						memories.rows.of,
						self.derive([review.value], ([{ repo }]) => ({ repo })),
						{ first: 1 },
					),
				],
				([{ rows }]) => rows[0]?.memory ?? EMPTY,
			);

			const agents = (): void => {
				if (caller.kind !== "agent") {
					throw forbidden("Only a session's agents do this.");
				}
			};

			const change = async (write: (now: Review) => Review, ctx: Context): Promise<Review> => {
				await review.update(write, ctx);

				return review.value.value;
			};

			const keepLeft = async (before: Review, after: Review, ctx: Context): Promise<void> => {
				const { repo } = after;
				const was = new Set(open(before).map(({ id }) => id));
				const now = after.findings.filter(({ id }) => was.has(id));
				const left = now.filter(({ settled: how }) => how === "left");
				await memories.leave({ repo, left: left.map((finding) => leftOf(finding, epochNow())) }, ctx);
				await memories.drop({ repo, ids: idsOf(now.filter((finding) => !left.includes(finding))) }, ctx);
			};

			const mustBeOwner = async (ctx: Context): Promise<void> => {
				const { person } = await (await ctx.get(People, {})).owner({}, ctx);

				if (caller.kind !== "person" || caller.person !== person) {
					throw forbidden("Only the owner of this Pi can post on GitHub.");
				}
			};

			/** Sends the replies that wait, and keeps which of them are out also when a later one fails. */
			const send = async (ctx: Context): Promise<void> => {
				const { pull } = review.value.value;

				for (const reply of pull === undefined ? [] : toPost(review.value.value)) {
					if (pull !== undefined) {
						await once(`${thing}/${reply.id}`, async () => postReply(review.value.value, pull, reply));
						await change((now) => posted(now, reply.id), ctx);
					}
				}
			};

			/** Sends them once the fixes are in and pushed. The page offers to try again. */
			const sendPushed = async (ctx: Context): Promise<void> => {
				const now = review.value.value;

				if (now.pushed === true && underWay(now).length === 0) {
					await send(ctx).catch((error: unknown) => {
						reportError("findings: a reply wasn't sent", error, ctx);
					});
				}
			};

			const ask = async (ctx: Context): Promise<void> => {
				const now = review.value.value;
				const { length: worth } = worthFixing(now, memory.value.rules);

				if (worth === 0 || now.waiting !== undefined) {
					return;
				}

				const { request } = await raiseAsServer(
					await ctx.get(Things, {}),
					ToChoose,
					{
						workspace,
						input: { workspace, review: thing, count: open(now).length, worth },
						why: "",
						by: { kind: "plugin", plugin: findingsPlugin.name },
						key: `${thing}:${String(now.round)}`,
					},
					ctx,
				);

				await change((last) => ({ ...last, waiting: request }), ctx);
			};

			/** Takes the row out of the Inbox; whoever may not answer it leaves it there, and it says it is over. */
			const answerAsked = async (request: Review["waiting"], ctx: Context): Promise<void> => {
				if (request === undefined) {
					return;
				}

				try {
					await (await ctx.get(Request, { request })).answer?.({ answer: "done" }, ctx);
				} catch (error) {
					if (!isChordError(error)) {
						throw error;
					}
				}
			};

			const settle = async (approve: boolean, ctx: Context): Promise<Finding[]> => {
				const before = review.value.value;
				const { pull } = before;
				const { rules } = memory.value;

				if (approve || toSay(before, rules).length > 0) {
					await mustBeOwner(ctx);
				}

				if (pull?.mine === false && (approve || toSay(before, rules).length > 0)) {
					const said = settled(before, rules);
					await once(thing, async () => postReview(said, pull, approve));
					await change(() => posted(said), ctx);
				} else {
					await change((now) => settled(now, rules), ctx);
				}

				const after = review.value.value;
				await keepLeft(before, after, ctx);
				await answerAsked(before.waiting, ctx);

				if (underWay(after).length === 0) {
					await send(ctx);
				}

				return after.findings.filter(({ settled: how, outcome }) => how === "fix" && outcome === undefined);
			};

			return {
				review: () => review.value,
				memory: () => memory,
				report: async (report, ctx) => {
					agents();
					const { left } = memory.value;
					await change((now) => reported(now, report, left), ctx);
					await ask(ctx);

					return review.value.value;
				},
				fixed: async ({ id, outcome }, ctx) => {
					agents();
					const isFirst = review.value.value.findings.find((each) => each.id === id)?.outcome === undefined;
					const after = await change((now) => fixed(now, id, outcome), ctx);

					if (isFirst) {
						await memories.countFixed({ repo: after.repo }, ctx);
					}

					await sendPushed(ctx);

					return after;
				},
				changed: async ({ ids }, ctx) => {
					agents();

					return memories.changed({ repo: review.value.value.repo, ids }, ctx);
				},
				choose: async ({ id, choice }, ctx) => {
					await change((now) => chosen(now, id, choice), ctx);

					return null;
				},
				settle: async ({ approve = false }, ctx) => settle(approve, ctx),
				send: async (_args, ctx) => {
					await mustBeOwner(ctx);
					await send(ctx);

					return null;
				},
				pushed: async (_args, ctx) => {
					agents();

					if (toPost(review.value.value).length > 0) {
						await change((now) => ({ ...now, pushed: true }), ctx);
						await sendPushed(ctx);
					}

					return null;
				},
				finish: async (_args, ctx) => {
					if (worthFixing(review.value.value, memory.value.rules).length > 0) {
						throw invalid("args", "Some findings still get a fix or a word. Leave them first.");
					}

					await settle(false, ctx);
					await change((now) => ({ ...now, done: true }), ctx);

					return null;
				},
				who: async ({ text }, ctx) => memories.who({ repo: review.value.value.repo, who: text }, ctx),
				bringBack: async ({ id }, ctx) => memories.drop({ repo: review.value.value.repo, ids: [id] }, ctx),
				rule: async ({ rule, on }, ctx) =>
					memories.rules({ repo: review.value.value.repo, rules: { ...memory.value.rules, [rule]: on } }, ctx),
			};
		},
	});
});

const busy = new Set<string>();

/** Two presses at once must not post twice. */
async function once(key: string, post: () => Promise<void>): Promise<void> {
	if (busy.has(key)) {
		throw invalid("args", "It is being posted already.");
	}

	busy.add(key);

	try {
		await post();
	} catch (error) {
		throw invalid("args", error instanceof Error ? error.message : String(error));
	} finally {
		busy.delete(key);
	}
}

function idsOf(findings: readonly Finding[]): string[] {
	return findings.map(({ id }) => id);
}
