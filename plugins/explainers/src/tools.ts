// The agents' tools on a session's explainers: one part or answer at a time, never the whole explainer.
import {
	agentTool,
	arr,
	bool,
	type Context,
	type Ctx,
	described,
	type EpochMs,
	epochNow,
	forbidden,
	int,
	invalid,
	obj,
	oneOf,
	opt,
	type PiRoamPrincipal,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { conversationKey } from "@earendil-works/pi-roam/v1/harness";
import { chord, type ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";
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
import {
	Image,
	imageOf,
	LOOK_ARGS,
	lookOf,
	STYLE_ARGS,
	type Studio,
	studioFrom,
	styleOf,
	Wrong,
	wantedLook,
} from "../artifacts/studio.ts";
import { commentsText, newestOf, type RunOf, talkAbout } from "../artifacts/worker.ts";
import {
	type Drawing,
	ExplainerId,
	ExplainerKind,
	type Piece,
	PieceDraft,
	PieceId,
	RecordingId,
	type Source,
	Title,
} from "../contract.ts";
import { drawingOf, isJson } from "./drawing.ts";
import { changedIn, filesRun, linesAt, recordingAt } from "./files.ts";
import { GOOD_PARTS } from "./good-parts.ts";
import { HOW_TO } from "./guide.ts";
import { titleOf } from "./section.ts";
import { subjectOf, Told } from "./told.ts";

/** Which explainer a tool means: the newest here, unless it is given. */
const Which = opt(ExplainerId);
const SIZE = { width: 780, height: 900 };
const HIGHEST = 2600;

const Given = obj({
	file: opt(described(str({ min: 1, max: 1000 }), "A file you read.")),
	lines: opt(described(str({ max: 40 }), 'The lines it rests on, such as "212-240". Few: at most 80.')),
	url: opt(described(str({ max: 2000 }), "Instead of `file`, the `https` address of a page you read.")),
	title: opt(described(Title, "What that page is called.")),
});

type Given = Static<typeof Given>;
type ToolApi = Pick<Parameters<CodeModeTool["execute"]>[1], "env" | "conversationId">;
type Read = Awaited<ReturnType<typeof openToRead>>;

async function open(explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) {
	return getThingWith(ExplainerKind, explainer, "edit", ctx);
}

async function openToRead(explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) {
	return getThingWith(ExplainerKind, explainer, "read", ctx);
}

export function explainerTools(
	{ here }: SessionObjects,
	runOf: RunOf,
	studioOf: () => Studio | undefined,
): readonly CodeModeTool[] {
	const opening =
		<Ref>(openIt: (explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) => Promise<Ref>) =>
		async <T>(
			explainer: ExplainerId | undefined,
			act: (ref: Ref, ctx: Ctx<PiRoamPrincipal>, id: ExplainerId) => Promise<T>,
			context: Context,
		): Promise<T> =>
			chord(async (ctx) => {
				const id = explainer ?? (await newestOf(ExplainerKind, here.info.value.workspace, ctx));

				return act(await openIt(id, ctx), ctx, id);
			}, context);

	const on = opening(open);
	const reading = opening(openToRead);

	const talkOf = async (explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) => {
		const talk = await talkAbout({ workspace: here.info.value.workspace, artifact: explainer }, ctx);

		if (talk === undefined) {
			throw forbidden("You may only look at this explainer.");
		}

		return talk;
	};

	const lookAt = async (explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) =>
		lookOf({ workspace: here.info.value.workspace, artifact: explainer }, ctx);

	const styleAt = async (explainer: ExplainerId, ctx: Ctx<PiRoamPrincipal>) =>
		styleOf({ workspace: here.info.value.workspace, artifact: explainer }, ctx);

	const studio = (): Studio => studioFrom(studioOf());

	/** A part's page, and what is wrong with it as far as its text tells. */
	const drawn = async (explainer: ExplainerId | undefined, id: string, isOther: boolean, context: Context) =>
		reading(
			explainer,
			async (ref, ctx, at) => {
				const { html, recordings } = await ref.source({ piece: id }, ctx);
				const piece = ref.pieces.value.find((each) => each.id === id);
				const style = await styleAt(at, ctx);

				return studio().draw(drawingOf(piece ?? { title: id, under: null }, html, recordings), style, isOther);
			},
			context,
		);

	/** A part as high as it is, up to a point: how high that is shows only once it is drawn. */
	const seen = async (html: string, { env, conversationId }: ToolApi, context: Context) => {
		const eyes = studio().eyes(env, `${here.info.value.workspace}-${conversationKey(conversationId)}`, context);
		const first = await eyes.look({ kind: "document", html }, SIZE);
		const foot = Math.ceil(Math.max(0, ...first.page.parts.map(({ box: [, y, , h] }) => y + h)));

		return foot <= SIZE.height
			? first
			: eyes.look({ kind: "document", html }, { ...SIZE, height: Math.min(foot + 24, HIGHEST) });
	};

	const wrongWith = async (
		explainer: ExplainerId,
		{ id, sources, recordings }: Piece,
		api: ToolApi,
		context: Context,
	): Promise<string[]> => {
		const { html, faults } = await drawn(explainer, id, false, context);

		const unsourced =
			sources.length + recordings.length === 0
				? ["nobody can check it: give `recordings` or `sources`, or say in it that this is what you know"]
				: [];

		try {
			const { page } = await seen(html, api, context);

			return [...new Set([...faults, ...page.flaws, ...unsourced])];
		} catch {
			return [...faults, ...unsourced];
		}
	};

	// Agents skip instructions that are only offered, so the first part waits until they were read.
	const read = new Set<string>();

	return [
		defineTool({
			name: "make",
			description:
				"Makes an empty explainer, before its first `part`. It opens for the person with its first part, and leaves a " +
				"card in the conversation. Only for a new subject: a question about one there is adds to it. Without `style` it " +
				`follows the session's design system, or \`site\` if there is none. ${MAKER_NOTE}`,
			parameters: obj({
				title: described(Title, 'What it explains, such as "How a photo gets to your screen".'),
				...STYLE_ARGS,
			}),
			structuredOutputSchema: obj({ explainer: ExplainerId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ title, style, values }, { conversationId }, context) =>
				answered(
					await chord(async (ctx) => {
						const explainer = await makeAsAgents(here, undefined, ExplainerKind, { name: title, input: {} }, ctx);

						const run = await runOf(conversationId, context);
						const ref = await open(explainer, ctx);

						await (await lookAt(explainer, ctx)).restyle(
							{ from: wantedLook(style, "site"), ...(values === undefined ? {} : { tuned: values }) },
							ctx,
						);

						// Its first round is this run's: what is drawn later in it isn't new to anyone.
						if (run !== undefined) {
							await ref.hear({ run }, ctx);
						}

						return {
							explainer,
							name: title,
							did: "made",
							told: { explainer, ...(await ref.leaveCard({}, ctx)) },
						};
					}, context),
				),
		}),
		defineTool({
			name: "part",
			description:
				"Makes a part people see at once, and answers what is wrong with it: print that. Give `html` for a new one, " +
				"`edits` for a small change, and only what changes otherwise. With `answers` it opens below what somebody " +
				"pointed at and settles their question.",
			parameters: obj({
				...PieceDraft,
				answers: opt(described(RowId, "The comment it answers, by asking for more on something.")),
				under: opt(described(PieceId, "The part it says more about, where nobody asked.")),
				sources: opt(described(arr(Given, { max: 12 }), "What you read for it. Replaces what was there.")),
				explainer: Which,
			}),
			structuredOutputSchema: obj({ explainer: ExplainerId, did: str(), wrong: Wrong }),
			execute: async ({ explainer, answers, under, sources, ...drawing }, api, context) => {
				if (drawing.html !== undefined && !read.has(String(api.conversationId))) {
					throw invalid(
						"args",
						`Not made. First read how to explain: return await tools.${agentTool(ExplainerKind.name, "look")}({}), ` +
							"all of it.",
					);
				}

				const given = await Promise.allSettled(
					(sources ?? []).map(async (each) => sourceOf(api.env, each, context)),
				);

				const from = sources && given.flatMap((each) => (each.status === "fulfilled" ? [each.value] : []));

				const unkept = given.flatMap((each) =>
					each.status === "rejected"
						? [`a source isn't kept: ${each.reason instanceof Error ? each.reason.message : String(each.reason)}`]
						: [],
				);

				const { id, piece } = await on(
					explainer,
					async (ref, ctx, at) => {
						const talk = answers === undefined ? undefined : await talkOf(at, ctx);
						const asked = talk?.comments.value.find((line) => line.id === answers);

						if (answers !== undefined && asked === undefined) {
							throw invalid("args", `There is no comment "${answers}" on this explainer.`);
						}

						const place = asked === undefined ? placeUnder(under) : { piece: asked.on, at: asked.part };

						const made = await ref.draw(
							{
								...drawing,
								...(from === undefined ? {} : { sources: from }),
								...(place === undefined ? {} : { under: place }),
							} satisfies Drawing,
							ctx,
						);

						if (answers !== undefined) {
							await talk?.reply({ comment: answers, text: `It is below: “${made.title}”.` }, ctx);
							await talk?.resolve({ comment: answers, resolved: true }, ctx);
						}

						return { id: at, piece: made };
					},
					context,
				);

				return answered({
					explainer: id,
					did: `${piece.version === 1 ? "made" : "changed"} ${piece.title}`,
					wrong: [...unkept, ...(await wrongWith(id, piece, api, context))],
				});
			},
		}),
		defineTool({
			name: "record",
			description:
				"Keeps what a program of yours wrote, for parts to draw from: a JSON file, or text. Run the program with your " +
				"shell tool first. The file goes to the page as it is, without passing through you. The same `recording` again " +
				"replaces it everywhere, also after what it ran changed.",
			parameters: obj({
				recording: described(RecordingId, "Your short name for it: scripts read it as `data[recording]`."),
				file: described(str({ min: 1, max: 1000 }), "Where the program wrote it."),
				how: described(
					str({ min: 1, max: 400 }),
					'The command that wrote it, such as "node trace.mjs > trace.json".',
				),
				of: described(
					arr(str({ min: 1, max: 1000 }), { max: 12 }),
					"The project's own files that it ran: people are told when one changes. Empty when there are none.",
				),
				explainer: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ explainer, recording: id, file, how, of: files }, { env }, context) => {
				const { text, at } = await recordingAt(machine(env), file, context);
				const of = await filesRun(machine(env), files, context);

				await on(
					explainer,
					async (ref, ctx) =>
						ref.record(
							{ recording: { id, how, file, size: text.length, at: at as EpochMs, of, version: 1 }, text },
							ctx,
						),
					context,
				);

				return answered(
					`kept as ${isJson(text) ? "JSON" : "text, since it is no JSON"}, ${String(text.length)} characters: ` +
						text.slice(0, 300),
				);
			},
		}),
		defineTool({
			name: "check",
			description:
				"Which parts rest on files that changed since. Read the lines again and give the part's `sources` anew, or run " +
				"it and `record` it again. Then change the part if it is wrong now.",
			parameters: obj({ explainer: Which }),
			structuredOutputSchema: str(),
			execute: async ({ explainer }, { env }, context) => {
				const { pieces, recordings } = await reading(
					explainer,
					async (ref) => Promise.resolve({ pieces: ref.pieces.value, recordings: ref.recordings.value }),
					context,
				);

				const changed = await changedIn(machine(env), pieces, recordings, context);

				return answered(
					changed
						.map(
							({ piece, file, from, isGone }) =>
								`${titleOf(pieces, piece)}: ${file}, ${typeof from === "number" ? `line ${String(from)}` : `run for ${from}`}, ` +
								(isGone === true ? "is gone" : "changed"),
						)
						.join("\n") || "Nothing changed.",
				);
			},
		}),
		defineTool({
			name: "style",
			description:
				"Changes the look of all parts at once: another `style`, or other `values`. `values` replaces the ones tried " +
				"before. To keep values for the whole project, write them to its design system.",
			parameters: obj({ ...STYLE_ARGS, explainer: Which }),
			structuredOutputSchema: str(),
			execute: async ({ explainer, style, values }, _api, context) =>
				answered(
					await on(
						explainer,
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
				"How to explain well, and what with: classes, tokens, rules. The first call answers all of it, and the first " +
				"`part` waits for that. `part` adds the finished parts nearest to yours, to begin from.",
			parameters: obj({
				part: opt(
					described(
						arr(oneOf(...GOOD), { min: 1, max: GOOD.length }),
						"The whole HTML of these finished parts, to begin from.",
					),
				),
				parts: LOOK_ARGS.parts,
				css: LOOK_ARGS.css,
				explainer: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ explainer, part, ...asked }, { conversationId }, context) =>
				answered(
					await reading(
						explainer,
						async (_ref, ctx, id) => {
							const finished = (part ?? []).map((each) => `<!-- ${each} -->\n${GOOD_PARTS[each]}`);
							const isFirst = !read.has(String(conversationId));
							const isAll = isFirst || (part === undefined && Object.keys(asked).length === 0);
							read.add(String(conversationId));

							if (!isAll && part !== undefined) {
								return finished.join("\n\n");
							}

							const style = await styleAt(id, ctx);
							// Its good screens are pages of an app, nothing to explain with.
							const own = style.look === null ? style : { ...style, look: { ...style.look, screens: [] } };
							const brief = studio().brief(own, isAll ? {} : asked);

							return [...(isAll ? [HOW_TO] : []), brief, ...finished].join("\n\n");
						},
						context,
					),
				),
		}),
		defineTool({
			name: "see",
			description:
				"A picture of a part as people see it before they press anything, and what is wrong with it. Always see a part " +
				"before you say it is done, and fix what looks weak. Show it to yourself with `image(result.image)`; never print " +
				"its `data`.",
			parameters: obj({
				part: PieceId,
				other: opt(described(bool(), "The look's other version: dark where it is light.")),
				explainer: Which,
			}),
			structuredOutputSchema: obj({ image: Image, wrong: Wrong }),
			execute: async ({ explainer, part, other }, api, context) => {
				const { html, faults } = await drawn(explainer, part, other === true, context);
				const picture = await seen(html, api, context);

				return answered({ image: imageOf(picture), wrong: [...faults, ...picture.page.flaws] });
			},
		}),
		defineTool({
			name: "show",
			description:
				"Ends a round: leaves a card of what you made since people last wrote. Call it once, when all is right.",
			parameters: obj({ explainer: Which }),
			structuredOutputSchema: obj({ explainer: ExplainerId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ explainer }, _api, context) =>
				answered(
					await on(
						explainer,
						async (ref, ctx, id) => ({
							explainer: id,
							name: ref.name.value,
							did: "shown",
							told: { explainer: id, ...(await ref.leaveCard({}, ctx)) },
						}),
						context,
					),
				),
		}),
		defineTool({
			name: "read",
			description:
				"What is in an explainer: parts (without their HTML), recordings and comments, with their ids. With `comment`, " +
				"that one's thread: its first words and the `last` ones, 30 unless you say.",
			parameters: obj({
				comment: opt(RowId),
				last: opt(int({ min: 1, max: THREAD_MAX })),
				explainer: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ explainer, ...asked }, _api, context) =>
				answered(
					await reading(
						explainer,
						async (ref, ctx, id) => {
							const at = { workspace: here.info.value.workspace, artifact: id, kind: ExplainerKind.name };
							const said = await commentsText(at, asked, ctx);

							return (asked.comment === undefined ? [outline(ref), ...said] : said).join("\n");
						},
						context,
					),
				),
		}),
		defineTool({
			name: "source",
			description: "A part's HTML, as it is now or as an earlier version was.",
			parameters: obj({ part: PieceId, version: opt(int({ min: 1 })), explainer: Which }),
			structuredOutputSchema: str(),
			execute: async ({ explainer, part, version }, _api, context) =>
				answered(
					await reading(
						explainer,
						async (ref, ctx) =>
							(await ref.source({ piece: part, ...(version === undefined ? {} : { version }) }, ctx)).html,
						context,
					),
				),
		}),
		defineTool({
			name: "reply",
			description:
				"Answers a comment that asks for a change, in a line: what you did, or why not. A question for more gets a " +
				"`part` with `answers` instead.",
			parameters: obj({ comment: RowId, text: Words, explainer: Which }),
			structuredOutputSchema: str(),
			execute: async ({ explainer, comment, text }, _api, context) =>
				answered(
					await on(
						explainer,
						async (_ref, ctx, id) => {
							await (await talkOf(id, ctx)).reply({ comment, text }, ctx);

							return "answered a comment";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "remove",
			description: "Removes a part, with those that say more about it and the comments on them.",
			parameters: obj({ part: PieceId, explainer: Which }),
			structuredOutputSchema: str(),
			execute: async ({ explainer, part }, _api, context) =>
				answered(
					await on(
						explainer,
						async (ref, ctx) => {
							await ref.removePiece({ piece: part }, ctx);

							return `removed ${part}`;
						},
						context,
					),
				),
		}),
	];
}

const GOOD = ["path", "recorded", "sides", "inside", "try"] as const satisfies readonly (keyof typeof GOOD_PARTS)[];

function machine(env: ExecutionEnv | undefined): ExecutionEnv {
	if (env === undefined) {
		throw invalid("args", "You work in no folder, so there are no files to read.");
	}

	return env;
}

async function sourceOf(
	env: ExecutionEnv | undefined,
	{ file, lines, url, title }: Given,
	context: Context,
): Promise<Source> {
	if (file !== undefined) {
		return linesAt(machine(env), { file, lines }, context);
	}

	if (url === undefined || !/^https?:\/\//u.test(url) || !URL.canParse(url)) {
		throw invalid("args", `"${url ?? title ?? ""}" is neither a \`file\` nor the \`url\` of a page.`);
	}

	return { kind: "page", url, title: title ?? new URL(url).hostname, at: epochNow() };
}

function placeUnder(piece: string | undefined): Drawing["under"] {
	return piece === undefined ? undefined : { piece, at: { name: "", path: "", text: "" } };
}

function outline(ref: Read): string {
	const pieces: readonly Piece[] = ref.pieces.value;

	const of = (piece: string | undefined, depth: number): string[] =>
		pieces
			.filter(({ under }) => under?.piece === piece)
			.flatMap(({ id, version, sources, recordings, faults, under }) => [
				[
					`${"  ".repeat(depth)}${titleOf(pieces, id)}, version ${String(version)}`,
					...(under === null || under.at.name === "" ? [] : [`on “${under.at.name}”`]),
					...(recordings.length === 0 ? [] : [`recorded: ${recordings.join(", ")}`]),
					...(sources.length === 0 ? [] : [`read: ${sources.map(wordsOf).join(", ")}`]),
					...(faults.length === 0 ? [] : [`wrong: ${faults.join("; ")}`]),
				].join(". "),
				...of(id, depth + 1),
			]);

	return [
		`"${ref.name.value}", round ${String(ref.round.value)}`,
		...of(undefined, 0),
		...ref.recordings.value.map(({ id, how, size }) => `Recording ${id}, ${String(size)} characters: ${how}`),
	].join("\n");
}

function wordsOf(source: Source): string {
	return source.kind === "file" ? `${source.file}:${String(source.from)}-${String(source.to)}` : source.url;
}
