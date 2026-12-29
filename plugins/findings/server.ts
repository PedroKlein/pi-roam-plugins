// The plugin on the server: the reviews, a value per thing, and what is kept about their repos.
import { defineFacet, epochNow, forbidden, invalid } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { type Finding, Review, ReviewKind } from "./contract.ts";
import { findingsPlugin } from "./plugin.ts";
import { EMPTY, Memories, serveMemories } from "./src/memory.ts";
import { chosen, fixed, leftOf, open, reported, settled, toFix } from "./src/review.ts";

const ReviewValue = findingsPlugin.thingValue(ReviewKind, "state", {
	version: 1,
	schema: Review,
	empty: { about: "", repo: "unknown", mode: "fix", round: 1, told: false, done: false, findings: [] },
});

export default defineFacet((host) => {
	serveMemories(host);

	thingServer(host, ReviewKind, {
		values: [ReviewValue],
		making: async ({ thing, input }, ctx) => {
			await ReviewValue.start(thing, { ...input, round: 1, told: false, done: false, findings: [] }, ctx);
		},
		implement: ({ thing, caller, self }) => {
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

			const people = (): void => {
				if (caller.kind !== "person") {
					throw forbidden("Only a person does this.");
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

			const settle = async (ctx: Context): Promise<Finding[]> => {
				const before = review.value.value;
				const { rules } = memory.value;
				const after = await change((now) => settled(now, rules), ctx);
				await keepLeft(before, after, ctx);

				return after.findings.filter(({ settled: how, outcome }) => how === "fix" && outcome === undefined);
			};

			return {
				review: () => review.value,
				memory: () => memory,
				report: async (report, ctx) => {
					agents();
					const { left } = memory.value;

					return change((now) => reported(now, report, left), ctx);
				},
				fixed: async ({ id, outcome }, ctx) => {
					agents();
					const isFirst = review.value.value.findings.find((each) => each.id === id)?.outcome === undefined;
					const after = await change((now) => fixed(now, id, outcome), ctx);

					if (isFirst) {
						await memories.countFixed({ repo: after.repo }, ctx);
					}

					return after;
				},
				changed: async ({ ids }, ctx) => {
					agents();

					return memories.changed({ repo: review.value.value.repo, ids }, ctx);
				},
				choose: async ({ id, choice }, ctx) => {
					people();
					await change((now) => chosen(now, id, choice), ctx);

					return null;
				},
				settle: async (_args, ctx) => {
					people();

					return settle(ctx);
				},
				finish: async (_args, ctx) => {
					people();

					if (toFix(review.value.value, memory.value.rules).length > 0) {
						throw invalid("args", "Some findings are still to be fixed. Leave them first.");
					}

					await settle(ctx);
					await change((now) => ({ ...now, done: true }), ctx);

					return null;
				},
				who: async ({ text }, ctx) => {
					people();

					return memories.who({ repo: review.value.value.repo, who: text }, ctx);
				},
				bringBack: async ({ id }, ctx) => {
					people();

					return memories.drop({ repo: review.value.value.repo, ids: [id] }, ctx);
				},
				rule: async ({ rule, on }, ctx) => {
					people();

					return memories.rules(
						{ repo: review.value.value.repo, rules: { ...memory.value.rules, [rule]: on } },
						ctx,
					);
				},
			};
		},
	});
});

function idsOf(findings: readonly Finding[]): string[] {
	return findings.map(({ id }) => id);
}
