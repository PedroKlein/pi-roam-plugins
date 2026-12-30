// What is said about an artifact, for whoever may see it, and who has it open.
import {
	type Admit,
	allow,
	type CallerKey,
	type Ctx,
	constant,
	deny,
	event,
	type FacetHost,
	forbidden,
	isChordError,
	method,
	type PersonId,
	type PiRoamPrincipal,
	Request,
	type RequestId,
	type Self,
	str,
	type ThingId,
	type Watchable,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerKey, Gives, raiseAsServer, Things } from "@earendil-works/pi-roam/v1/server";
import { Asked } from "../contract.ts";
import { type Ask, type Author, type Here, Keeping, Motion, Talk, Viewer } from "../share/contract.ts";
import { artifactsPlugin } from "../share/plugin.ts";
import { TalkStore } from "./talk-store.ts";
import { lineOf } from "./threads.ts";

const ROWS = { first: 1000 };
/** A page sends about 30 a second. */
const MOTION_PER_SECOND = 60;
const TICKS = ["read", "join", "edit"] as const;

/** One artifact's motion, for everyone who has it open in a place. */
const Moves = artifactsPlugin.local("moves", {
	version: 1,
	params: { workspace: WorkspaceId, artifact: str<ThingId>() },
	members: { motion: event(Motion), move: method(Motion) },
});

export function serveTalk(host: FacetHost<PiRoamPrincipal>): void {
	host.serve(Moves, (_params, self) => {
		const motion = self.events<Motion>();
		const mayMove = budget();

		return {
			motion,
			move: async (moved) => {
				if (mayMove(moved.key)) {
					motion.emit(moved);
				}

				return Promise.resolve(null);
			},
		};
	});

	host.serve(Viewer, () => ({}), { admit: mayView });

	host.serve(
		Talk,
		({ workspace, artifact }, principal, _admitted, self) => {
			const store = self.get(TalkStore, {});
			const moves = self.get(Moves, { workspace, artifact });
			const key = callerKey(principal);
			const of = { artifact };

			const by: Author = {
				key,
				name: principal.kind === "person" ? principal.name : "Pi",
				agent: principal.kind !== "person",
			};

			/** Puts a question in the Inbox of each of those asked, and takes them back if `write` fails. */
			const asking = async (
				{ comment, text }: { readonly comment: string; readonly text: string },
				people: readonly { readonly person: PersonId; readonly name: string }[],
				ctx: Ctx<PiRoamPrincipal>,
				write: (asks: Ask[]) => Promise<void>,
			): Promise<null> => {
				const asks: Ask[] = [];

				if (people.length === 0) {
					await write(asks);

					return null;
				}

				if (principal.kind !== "person") {
					throw forbidden("Only people ask each other here.");
				}

				const kind = await kindOf(workspace, artifact, key, ctx);

				try {
					for (const { person, name } of people) {
						if (person !== principal.person) {
							const { request } = await raiseAsServer(
								await ctx.get(Things, {}),
								Asked,
								{
									workspace,
									input: { kind, artifact, comment, text },
									why: "",
									by: { kind: "person", person: principal.person },
									to: [person],
								},
								ctx,
							);

							asks.push({ person, name, key: `person:${person}`, request });
						}
					}

					await write(asks);
				} catch (error) {
					await settle(
						asks.map(({ request }) => request),
						ctx,
					);

					throw error;
				}

				return null;
			};

			return {
				me: () => constant<string>(key),
				here: () => hereOn(host, self, artifact),
				motion: () => moves.motion,
				comments: () =>
					self.derive(
						[self.liveQuery(store.comments.of, of, ROWS), self.liveQuery(store.asks.of, of, ROWS)],
						([{ rows }, { rows: asks }]) =>
							rows
								.map(({ data }) =>
									lineOf(
										data,
										asks.filter(({ comment }) => comment === data.id).map(({ ask }) => ask),
									),
								)
								.sort((a, b) => a.first.at - b.first.at),
					),
				move: async ({ tab, moving }, ctx) => moves.move({ tab, key, moving }, ctx),
				thread: async (args, ctx) => store.thread({ ...of, ...args }, ctx),
				comment: async ({ asks = [], ...args }, ctx) =>
					asking({ comment: args.id, text: args.text }, asks, ctx, async (asked) => {
						await store.comment({ ...of, ...args, asks: asked, by }, ctx);
					}),
				reply: async ({ asks = [], ...args }, ctx) =>
					asking(args, asks, ctx, async (asked) => {
						await settle(await store.reply({ ...of, ...args, asks: asked, by }, ctx), ctx, args.text);
					}),
				stopWaiting: async (args, ctx) => settle(await store.stopWaiting({ ...of, ...args }, ctx), ctx),
				resolve: async (args, ctx) => settle(await store.resolve({ ...of, ...args }, ctx), ctx),
				send: async (args, ctx) => {
					mustBeAgent(principal);

					return store.send({ ...of, ...args }, ctx);
				},
				hear: async (args, ctx) => {
					mustBeAgent(principal);

					return store.hear({ ...of, ...args }, ctx);
				},
				drop: async ({ on }, ctx) => settle(await store.drop({ ...of, on }, ctx), ctx),
			};
		},
		{ admit: mayTalk },
	);

	host.serve(
		Keeping,
		({ artifact }, _principal, _admitted, self) => {
			const store = self.get(TalkStore, {});

			return {
				end: async (_args, ctx) => settle(await store.drop({ artifact }, ctx), ctx),
				adopt: async (args, ctx) => store.adopt({ artifact, ...args }, ctx),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("only a kind's own server code does this")),
		},
	);
}

/** Gives the ticks someone has on the thing itself. */
const mayTalk: Admit<typeof Talk, PiRoamPrincipal> = ({ workspace, artifact }, principal, self) => {
	return self.derive([ticksOn(workspace, artifact, principal, self)], ([ticks]) =>
		ticks.length === 0 ? deny("no access to this artifact") : allow({ granted: ticks }),
	);
};

/** Lets someone in who may do what their page says they can. */
const mayView: Admit<typeof Viewer, PiRoamPrincipal> = ({ workspace, artifact, can }, principal, self) => {
	if (principal.kind !== "person") {
		return constant(deny("only people look at an artifact's page"));
	}

	return self.derive([ticksOn(workspace, artifact, principal, self)], ([ticks]) =>
		ticks.includes(({ look: "read", join: "join", all: "edit" } as const)[can])
			? allow({})
			: deny("no access to this artifact"),
	);
};

function ticksOn(
	workspace: WorkspaceId,
	artifact: ThingId,
	principal: PiRoamPrincipal,
	self: Pick<Self<PiRoamPrincipal>, "get" | "derive">,
): Watchable<(typeof TICKS)[number][]> {
	const { answers } = self.get(Gives, { workspace, callerKey: callerKey(principal) });

	return self.derive([answers], ([given]) => {
		const has: readonly string[] = Object.hasOwn(given, artifact) ? (given[artifact]?.ticks ?? []) : [];

		return TICKS.filter((tick) => has.includes(tick));
	});
}

/** Everyone who has `artifact` open, once for each tab. */
function hereOn(host: FacetHost<PiRoamPrincipal>, self: Self<PiRoamPrincipal>, artifact: ThingId): Watchable<Here[]> {
	return self.derive([host.references(Viewer)], ([held]) =>
		held.flatMap(({ params, principal }) =>
			params.artifact !== artifact || principal?.kind !== "person"
				? []
				: [
						{
							tab: params.tab,
							by: { key: callerKey(principal), name: principal.name, agent: false },
							can: params.can,
						},
					],
		),
	);
}

async function kindOf(
	workspace: WorkspaceId,
	artifact: ThingId,
	key: CallerKey,
	ctx: Ctx<PiRoamPrincipal>,
): Promise<string> {
	const things = await ctx.get(Things, {});
	const answer = await things.answerOf({ workspace, thing: artifact, callerKey: key }, ctx);

	return answer?.kind ?? "";
}

/**
 * Takes needless questions out of the Inbox, as far as the caller may: the one who asked takes theirs back, and the one
 * asked has answered with `text`. Nobody may do it for others: their form says that it is over.
 */
async function settle(requests: readonly RequestId[], ctx: Ctx<PiRoamPrincipal>, text?: string): Promise<null> {
	for (const request of requests) {
		try {
			const question = await ctx.get(Request, { request });

			if (question.withdraw !== undefined) {
				await question.withdraw({}, ctx);
			} else if (text === undefined) {
				await question.decline?.({}, ctx);
			} else {
				await question.answer?.({ answer: { text } }, ctx);
			}
		} catch (error) {
			if (!isChordError(error)) {
				throw error;
			}
		}
	}

	return null;
}

function mustBeAgent(principal: PiRoamPrincipal): void {
	if (principal.kind !== "worker") {
		throw forbidden("Only a session's agents do this.");
	}
}

function budget(): (key: string) => boolean {
	const sent = new Map<string, number>();
	let second = 0;

	return (key) => {
		const now = Math.floor(Date.now() / 1000);

		if (now !== second) {
			second = now;
			sent.clear();
		}

		const count = (sent.get(key) ?? 0) + 1;
		sent.set(key, count);

		return count <= MOTION_PER_SECOND;
	};
}
