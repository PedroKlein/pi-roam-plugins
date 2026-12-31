// The agents' tools on a session's decks: one slide or answer at a time, never the whole deck.
import {
	agentTool,
	arr,
	bool,
	type Context,
	type Ctx,
	described,
	forbidden,
	int,
	invalid,
	obj,
	oneOf,
	opt,
	type PiRoamPrincipal,
	str,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord } from "@earendil-works/pi-roam/v1/worker";
import {
	answered,
	type CodeModeTool,
	defineTool,
	getThingWith,
	MAKER_NOTE,
	makeAsAgents,
	type SessionObjects,
} from "@earendil-works/pi-roam/v1/worker/harness";
import { RowId, THREAD_MAX, Words } from "../artifacts/contract.ts";
import type { Style } from "../artifacts/looks.ts";
import {
	Image,
	imageOf,
	LOOK_ARGS,
	lookOf,
	type ReadPart,
	STYLE_ARGS,
	type Studio,
	studioFrom,
	styleOf,
	Wrong,
	wantedLook,
} from "../artifacts/studio.ts";
import { commentsText, newestOf, type RunOf, talkAbout } from "../artifacts/worker.ts";
import { DeckId, DeckKind, Minutes, SLIDE, type Slide, SlideDraft, SlideId, Title } from "../contract.ts";
import { GOOD_SLIDES } from "./good-slides.ts";
import { HOW_TO } from "./guide.ts";
import { titleOf } from "./section.ts";
import { asSlide } from "./slide-css.ts";
import { subjectOf, Told } from "./told.ts";

/** Which deck a tool means: the newest here, unless it is given. */
const Which = opt(DeckId);
const SIZE = { width: SLIDE.w, height: SLIDE.h };
/** Smaller than this, nobody reads it from the back of a room. */
const SMALLEST = 16;
const Long = opt(described(Minutes, "How many minutes the talk takes to give, with what is said."));

type ToolApi = Pick<Parameters<CodeModeTool["execute"]>[1], "env" | "conversationId">;
type Read = Awaited<ReturnType<typeof openToRead>>;

async function open(deck: DeckId, ctx: Ctx<PiRoamPrincipal>) {
	return getThingWith(DeckKind, deck, "edit", ctx);
}

async function openToRead(deck: DeckId, ctx: Ctx<PiRoamPrincipal>) {
	return getThingWith(DeckKind, deck, "read", ctx);
}

export function deckTools(
	{ here }: SessionObjects,
	runOf: RunOf,
	studioOf: () => Studio | undefined,
): readonly CodeModeTool[] {
	const opening =
		<Ref>(openIt: (deck: DeckId, ctx: Ctx<PiRoamPrincipal>) => Promise<Ref>) =>
		async <T>(
			deck: DeckId | undefined,
			act: (ref: Ref, ctx: Ctx<PiRoamPrincipal>, id: DeckId) => Promise<T>,
			context: Context,
		): Promise<T> =>
			chord(async (ctx) => {
				const id = deck ?? (await newestOf(DeckKind, here.info.value.workspace, ctx));

				return act(await openIt(id, ctx), ctx, id);
			}, context);

	const on = opening(open);
	const reading = opening(openToRead);

	const talkOf = async (deck: DeckId, ctx: Ctx<PiRoamPrincipal>) => {
		const talk = await talkAbout({ workspace: here.info.value.workspace, artifact: deck }, ctx);

		if (talk === undefined) {
			throw forbidden("You may only look at this deck.");
		}

		return talk;
	};

	const lookAt = async (deck: DeckId, ctx: Ctx<PiRoamPrincipal>) =>
		lookOf({ workspace: here.info.value.workspace, artifact: deck }, ctx);

	const styleAt = async (deck: DeckId, ctx: Ctx<PiRoamPrincipal>) =>
		styleOf({ workspace: here.info.value.workspace, artifact: deck }, ctx);

	const studio = (): Studio => studioFrom(studioOf());

	const drawn = async (deck: DeckId | undefined, slide: string, isOther: boolean, context: Context) =>
		reading(
			deck,
			async (ref, ctx, id) => {
				const { html } = await ref.source({ slide }, ctx);

				return studio().draw(asSlide(html), await styleAt(id, ctx), isOther);
			},
			context,
		);

	const seen = async (html: string, { env, conversationId }: ToolApi, context: Context) =>
		studio()
			.eyes(env, `${here.info.value.workspace}-${conversationKey(conversationId)}`, context)
			.look({ kind: "document", html }, SIZE);

	/** What is wrong with a slide just drawn, as far as this session can tell without a browser. */
	const wrongWith = async (deck: DeckId, slide: string, api: ToolApi, context: Context): Promise<string[]> => {
		const { html, faults } = await drawn(deck, slide, false, context);

		try {
			const { page } = await seen(html, api, context);

			return [...new Set([...faults, ...page.flaws, ...tooSmall(page.parts)])];
		} catch {
			return [...faults];
		}
	};

	// Agents skip instructions that are only offered, so the first slide waits until they were read.
	const read = new Set<string>();

	return [
		defineTool({
			name: "make",
			description:
				"Makes an empty deck, before its first `slide`. It opens for the person with its first slide, and leaves a " +
				"card in the conversation. Only for a new talk: go on with the one there is otherwise. Without `style` it " +
				`follows the session's design system, or \`site\` if there is none. ${MAKER_NOTE}`,
			parameters: obj({
				title: described(Title, 'The talk\'s title, such as "Full huts, empty beds".'),
				minutes: Long,
				...STYLE_ARGS,
			}),
			structuredOutputSchema: obj({ deck: DeckId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ title, minutes, style, values }, { conversationId }, context) =>
				answered(
					await chord(async (ctx) => {
						const deck = await makeAsAgents(here, undefined, DeckKind, { name: title, input: {} }, ctx);
						const run = await runOf(conversationId, context);
						const ref = await open(deck, ctx);

						await (await lookAt(deck, ctx)).restyle(
							{ from: wantedLook(style, "site"), ...(values === undefined ? {} : { tuned: values }) },
							ctx,
						);

						if (minutes !== undefined) {
							await ref.plan({ minutes }, ctx);
						}

						// Its first round is this run's: what is drawn later in it isn't new to anyone.
						if (run !== undefined) {
							await ref.hear({ run }, ctx);
						}

						return {
							deck,
							name: title,
							did: "made",
							told: { deck, ...(await ref.leaveCard({}, ctx)) },
						};
					}, context),
				),
		}),
		defineTool({
			name: "slide",
			description:
				"Makes a slide people see at once, and answers what is wrong with it: print that. Give `html` for a new one, " +
				"`edits` for a small change, and only what changes otherwise.",
			parameters: obj({ ...SlideDraft, deck: Which }),
			structuredOutputSchema: obj({ deck: DeckId, did: str(), wrong: Wrong }),
			execute: async ({ deck, ...drawing }, api, context) => {
				if (drawing.html !== undefined && !read.has(String(api.conversationId))) {
					throw invalid(
						"args",
						`Not made. First read how to make slides: return await tools.${agentTool(DeckKind.name, "look")}({}), ` +
							"all of it.",
					);
				}

				const { id, slide } = await on(
					deck,
					async (ref, ctx, at) => ({ id: at, slide: await ref.draw(drawing, ctx) }),
					context,
				);

				return answered({
					deck: id,
					did: `${slide.version === 1 ? "made" : "changed"} ${slide.title}`,
					wrong:
						drawing.html === undefined && drawing.edits === undefined
							? []
							: await wrongWith(id, slide.id, api, context),
				});
			},
		}),
		defineTool({
			name: "style",
			description:
				"Changes the look of all slides at once: another `style`, or other `values`. `values` replaces the ones tried " +
				"before. To keep values for the whole project, write them to its design system.",
			parameters: obj({ ...STYLE_ARGS, deck: Which }),
			structuredOutputSchema: str(),
			execute: async ({ deck, style, values }, _api, context) =>
				answered(
					await on(
						deck,
						async (_ref, ctx, id) => {
							await (await lookAt(id, ctx)).restyle(
								{
									...(style === undefined ? {} : { from: wantedLook(style, "site") }),
									...(values === undefined ? {} : { tuned: values }),
								},
								ctx,
							);

							return "changed the look";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "look",
			description:
				"How to make good slides, and what with: classes, tokens, parts, rules. The first call answers all of it, and " +
				"the first `slide` waits for that. `slide` adds the finished slides nearest to yours, to begin from.",
			parameters: obj({
				slide: opt(
					described(
						arr(oneOf(...GOOD), { min: 1, max: GOOD.length }),
						"The whole HTML of these finished slides, to begin from.",
					),
				),
				parts: LOOK_ARGS.parts,
				css: LOOK_ARGS.css,
				deck: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ deck, slide, ...asked }, { conversationId }, context) =>
				answered(
					await reading(
						deck,
						async (_ref, ctx, id) => {
							const finished = (slide ?? []).map((each) => `<!-- ${each} -->\n${GOOD_SLIDES[each]}`);
							const isFirst = !read.has(String(conversationId));
							const isAll = isFirst || (slide === undefined && Object.keys(asked).length === 0);
							read.add(String(conversationId));

							if (!isAll && slide !== undefined) {
								return finished.join("\n\n");
							}

							const style = await styleAt(id, ctx);
							const brief = studio().brief(withoutScreens(style), isAll ? {} : asked);

							return [...(isAll ? [HOW_TO] : []), brief, ...finished].join("\n\n");
						},
						context,
					),
				),
		}),
		defineTool({
			name: "see",
			description:
				"A picture of a slide as people see it, and what is wrong with it. Always see a slide before you say it is " +
				"done, and fix what looks weak. Show it to yourself with `image(result.image)`; never print its `data`.",
			parameters: obj({
				slide: SlideId,
				other: opt(described(bool(), "The look's other version: dark where it is light.")),
				deck: Which,
			}),
			structuredOutputSchema: obj({ image: Image, wrong: Wrong }),
			execute: async ({ deck, slide, other }, api, context) => {
				const { html, faults } = await drawn(deck, slide, other === true, context);
				const picture = await seen(html, api, context);

				return answered({
					image: imageOf(picture),
					wrong: [...faults, ...picture.page.flaws, ...tooSmall(picture.page.parts)],
				});
			},
		}),
		defineTool({
			name: "show",
			description:
				"Ends a round: leaves a card of what you made since people last wrote. Call it once, when all is right.",
			parameters: obj({ minutes: Long, deck: Which }),
			structuredOutputSchema: obj({ deck: DeckId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ deck, minutes }, _api, context) =>
				answered(
					await on(
						deck,
						async (ref, ctx, id) => {
							if (minutes !== undefined) {
								await ref.plan({ minutes }, ctx);
							}

							return {
								deck: id,
								name: ref.name.value,
								did: "shown",
								told: { deck: id, ...(await ref.leaveCard({}, ctx)) },
							};
						},
						context,
					),
				),
		}),
		defineTool({
			name: "start",
			description:
				"Says which slides you are about to change, before you write them: people see that on them. Skip it when you " +
				"write them at once.",
			parameters: obj({ slides: arr(SlideId, { min: 1, max: 50 }), deck: Which }),
			structuredOutputSchema: str(),
			execute: async ({ deck, slides }, _api, context) =>
				answered(
					await on(
						deck,
						async (ref, ctx) => {
							await ref.start({ slides }, ctx);

							return "started";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "read",
			description:
				"What is in a deck: slides with their notes (without their HTML) and comments, with their ids. With " +
				"`comment`, that one's thread: its first words and the `last` ones, 30 unless you say.",
			parameters: obj({
				comment: opt(RowId),
				last: opt(int({ min: 1, max: THREAD_MAX })),
				deck: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ deck, ...asked }, _api, context) =>
				answered(
					await reading(
						deck,
						async (ref, ctx, id) => {
							const at = { workspace: here.info.value.workspace, artifact: id, kind: DeckKind.name };
							const said = await commentsText(at, asked, ctx);

							return (asked.comment === undefined ? [outline(ref), ...said] : said).join("\n");
						},
						context,
					),
				),
		}),
		defineTool({
			name: "source",
			description: "A slide's HTML, as it is now or as an earlier version was.",
			parameters: obj({ slide: SlideId, version: opt(int({ min: 1 })), deck: Which }),
			structuredOutputSchema: str(),
			execute: async ({ deck, ...asked }, _api, context) =>
				answered(await reading(deck, async (ref, ctx) => (await ref.source(asked, ctx)).html, context)),
		}),
		defineTool({
			name: "reply",
			description:
				"Answers a comment, in a line: what you did, or why not. People look at it then, and close it themselves.",
			parameters: obj({ comment: RowId, text: Words, deck: Which }),
			structuredOutputSchema: str(),
			execute: async ({ deck, comment, text }, _api, context) =>
				answered(
					await on(
						deck,
						async (_ref, ctx, id) => {
							await (await talkOf(id, ctx)).reply({ comment, text }, ctx);

							return "answered a comment";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "ask",
			description:
				"Puts a question of yours on a slide, where people answer it. For what you can't know and can go on without: " +
				"a figure, a name, a date.",
			parameters: obj({
				slide: SlideId,
				part: opt(described(str({ min: 1, max: 120 }), "The part's `data-name`. Omit for the whole slide.")),
				text: Words,
				deck: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ deck, slide, part, text }, _api, context) =>
				answered(
					await on(
						deck,
						async (ref, ctx, id) => {
							const { html } = await ref.source({ slide }, ctx);

							if (part !== undefined && !html.includes(`data-name="${part}"`)) {
								throw invalid("args", `No part of "${slide}" has \`data-name="${part}"\`.`);
							}

							await (await talkOf(id, ctx)).comment(
								{
									id: uuidv7(),
									on: slide,
									part: { name: part ?? "", path: part === undefined ? "" : "named", text: "" },
									spot: { x: 1, y: 0 },
									text,
								},
								ctx,
							);

							return "asked a question";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "remove",
			description: "Removes a slide, with the comments on it.",
			parameters: obj({ slide: SlideId, deck: Which }),
			structuredOutputSchema: str(),
			execute: async ({ deck, slide }, _api, context) =>
				answered(
					await on(
						deck,
						async (ref, ctx) => {
							await ref.removeSlide({ slide }, ctx);

							return `removed ${slide}`;
						},
						context,
					),
				),
		}),
	];
}

const GOOD = [
	"cover",
	"claim",
	"chart",
	"steps",
	"sides",
	"ask",
] as const satisfies readonly (keyof typeof GOOD_SLIDES)[];

/** The look without its good screens: those are pages, not slides. */
function withoutScreens(style: Style): Style {
	return style.look === null ? style : { ...style, look: { ...style.look, screens: [] } };
}

function tooSmall(parts: readonly ReadPart[]): string[] {
	const small = parts.filter(({ text, look }) => text !== "" && look.size < SMALLEST);

	return small.length === 0
		? []
		: [
				`too small to read from the back of a room: ${small
					.slice(0, 5)
					.map(({ text, look }) => `"${text.slice(0, 40)}" at ${String(look.size)} px`)
					.join(", ")}`,
			];
}

function outline(ref: Read): string {
	const slides: readonly Slide[] = ref.slides.value;
	const minutes = ref.minutes.value;

	return [
		`"${ref.name.value}", round ${String(ref.round.value)}${minutes === null ? "" : `, ${String(minutes)} minutes`}`,
		...slides.flatMap(({ id, version, notes, faults }) => [
			`${titleOf(slides, id)}, version ${String(version)}${faults.length === 0 ? "" : `. Wrong: ${faults.join("; ")}`}`,
			...(notes === "" ? [] : [`  notes: ${notes}`]),
		]),
	].join("\n");
}
