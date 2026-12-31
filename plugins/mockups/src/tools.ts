// The agents' tools on a session's mockups: one screen, note or answer at a time, never the whole canvas.
import { gunzipSync } from "node:zlib";
import {
	agentTool,
	arr,
	bool,
	type Context,
	type Ctx,
	described,
	epochNow,
	forbidden,
	int,
	invalid,
	obj,
	opt,
	type PiRoamPrincipal,
	str,
	uuidv7,
	type WorkspaceId,
	withTicks,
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
import {
	Image,
	imageOf,
	LOOK_ARGS,
	lookOf,
	type Seen,
	type Sight,
	STYLE_ARGS,
	type Studio,
	studioFrom,
	styleOf,
	Wrong,
	wantedLook,
} from "../artifacts/studio.ts";
import { commentsText, newestOf, type RunOf, talkAbout } from "../artifacts/worker.ts";
import { type Difference, MockupId, MockupKind, type Screen, ScreenDraft, ScreenId, Title } from "../contract.ts";
import { compare } from "./compare.ts";
import { howToDraw } from "./guide.ts";
import { partsText, unknownParts } from "./roam-parts.ts";
import { subjectOf, Told } from "./told.ts";

/** Which mockup a tool means: the newest here, unless it is given. */
const Which = opt(MockupId);

/** Pi Roam's own page, as a plugin's part is shown on it. */
const ROAM_SIZE = { width: 1280, height: 860 };

type ToolApi = Pick<Parameters<CodeModeTool["execute"]>[1], "env" | "conversationId">;

type Edit = Awaited<ReturnType<typeof open>>;
type Read = Awaited<ReturnType<typeof openToRead>>;

async function open(mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) {
	return getThingWith(MockupKind, mockup, "edit", ctx);
}

async function openToRead(mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) {
	return getThingWith(MockupKind, mockup, "read", ctx);
}

export function mockupTools(
	{ here }: SessionObjects,
	runOf: RunOf,
	studioOf: () => Studio | undefined,
): readonly CodeModeTool[] {
	const opening =
		<Ref>(openIt: (mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) => Promise<Ref>) =>
		async <T>(
			mockup: MockupId | undefined,
			act: (ref: Ref, ctx: Ctx<PiRoamPrincipal>, id: MockupId) => Promise<T>,
			context: Context,
		): Promise<T> =>
			chord(async (ctx) => {
				const id = mockup ?? (await newestOf(MockupKind, here.info.value.workspace, ctx));

				return act(await openIt(id, ctx), ctx, id);
			}, context);

	const on = opening(open);
	const reading = opening(openToRead);

	const talkOf = async (mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) => {
		const talk = await talkAbout({ workspace: here.info.value.workspace, artifact: mockup }, ctx);

		if (talk === undefined) {
			throw forbidden("You may only look at this mockup.");
		}

		return talk;
	};

	const lookAt = async (mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) =>
		lookOf({ workspace: here.info.value.workspace, artifact: mockup }, ctx);

	const styleAt = async (mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) =>
		styleOf({ workspace: here.info.value.workspace, artifact: mockup }, ctx);

	const studio = (): Studio => studioFrom(studioOf());

	const eyesOf = ({ env, conversationId }: ToolApi, context: Context) =>
		studio().eyes(env, `${here.info.value.workspace}-${conversationKey(conversationId)}`, context);

	const sightOf = async (ref: Read, id: MockupId, screen: Screen, isOther: boolean, ctx: Ctx<PiRoamPrincipal>) => {
		if (screen.look === "roam") {
			const can = withTicks(ref, "edit");

			if (can === undefined) {
				throw forbidden("Only who may change this mockup sees a screen of Pi Roam's own parts.");
			}

			const { packed, faults } = await can.drawing({ screen: screen.id }, ctx);

			return { html: gunzipSync(Buffer.from(packed, "base64")).toString(), faults };
		}

		const { html } = await ref.source({ screen: screen.id }, ctx);

		return studio().draw(html, await styleAt(id, ctx), isOther);
	};

	const seeing = async (
		mockup: MockupId | undefined,
		id: string,
		isOther: boolean,
		api: ToolApi,
		context: Context,
	) => {
		const { screen, html, faults } = await reading(
			mockup,
			async (ref, ctx, at) => {
				const wanted = found(ref.screens.value, id);

				return { screen: wanted, ...(await sightOf(ref, at, wanted, isOther, ctx)) };
			},
			context,
		);

		const seen = await eyesOf(api, context).look({ kind: "document", html }, sizeOf(screen));

		return { seen, wrong: [...faults, ...seen.page.flaws] };
	};

	// Waiting for a page that never opens takes a while, so it is done once.
	let isAlone = false;

	/** What is wrong with a screen just drawn, as far as this session can tell without a browser or an open page. */
	const wrongWith = async (screen: Screen, mockup: MockupId, api: ToolApi, context: Context): Promise<string[]> => {
		const { html, style, isOpen } = await on(
			mockup,
			async (ref, ctx, id) => ({
				html: (await ref.source({ screen: screen.id }, ctx)).html,
				style: await styleAt(id, ctx),
				isOpen: (await talkOf(id, ctx)).here.value.length > 0,
			}),
			context,
		);

		const known = screen.look === "roam" ? unknownParts(html) : studio().draw(html, style).faults;

		if (screen.look === "roam" && isAlone && !isOpen) {
			return [...known];
		}

		try {
			const { wrong } = await seeing(mockup, screen.id, false, api, context);

			isAlone = false;

			return [...new Set([...known, ...wrong])];
		} catch {
			isAlone = !isOpen;

			return [...known];
		}
	};

	// Agents skip instructions that are only offered, so the first drawing waits until they were read.
	const read = new Set<string>();

	const howTo = (conversation: ToolApi["conversationId"], look: Screen["look"]): string => {
		const key = `${look} ${String(conversation)}`;
		const isNew = !read.has(key);
		read.add(key);

		return isNew ? `${howToDraw(look)}\n\n` : "";
	};

	const mustHaveRead = (conversation: ToolApi["conversationId"], look: Screen["look"]): void => {
		if (!read.has(`${look} ${String(conversation)}`)) {
			const how = agentTool(MockupKind.name, look === "roam" ? "parts" : "look");

			throw invalid(
				"args",
				`Not drawn. First read how to draw and with what: return await tools.${how}({}), all of it.`,
			);
		}
	};

	const did = (id: MockupId, ref: Edit, text: string) => ({ mockup: id, name: ref.name.value, did: text });

	return [
		defineTool({
			name: "make",
			description:
				"Makes an empty mockup, before its first `screen`. It opens for the person with its first screen, and " +
				"leaves a card in the conversation. Only for a new subject: go on with the one there is otherwise. Without " +
				"`style` it draws with the session's design system, or `work` if there is none. " +
				MAKER_NOTE,
			parameters: obj({
				title: described(Title, 'What it is of, in a few words, such as "Hut booking".'),
				...STYLE_ARGS,
			}),
			structuredOutputSchema: obj({ mockup: MockupId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ title, style, values }, { conversationId }, context) =>
				answered(
					await chord(async (ctx) => {
						const id = await makeAsAgents(here, undefined, MockupKind, { name: title, input: {} }, ctx);
						const run = await runOf(conversationId, context);

						const ref = await open(id, ctx);
						const from = wantedLook(style, "work");

						await (await lookAt(id, ctx)).restyle(
							{ from, ...(values === undefined ? {} : { tuned: values }) },
							ctx,
						);

						// Its first round is this run's: what is drawn later in it isn't new to anyone.
						if (run !== undefined) {
							await ref.hear({ run }, ctx);
						}

						return {
							mockup: id,
							name: title,
							did: "made",
							told: { mockup: id, ...(await ref.leaveCard({}, ctx)) },
						};
					}, context),
				),
		}),
		defineTool({
			name: "screen",
			description:
				"Draws a screen people see at once, and answers what is wrong with it: print that. Give `html` for a new one, " +
				"`edits` for a small change, and only what changes otherwise.",
			parameters: obj({ ...ScreenDraft, mockup: Which }),
			structuredOutputSchema: obj({ mockup: MockupId, name: str(), did: str(), wrong: Wrong }),
			execute: async ({ mockup, ...drawing }, api, context) => {
				const { screen, ...done } = await on(
					mockup,
					async (ref, ctx, id) => {
						const look =
							drawing.look ?? ref.screens.value.find((each) => each.id === drawing.screen)?.look ?? "plain";

						if (drawing.html !== undefined) {
							mustHaveRead(api.conversationId, look);
						}

						const drawn = await ref.draw(drawing, ctx);

						return {
							screen: drawn,
							...did(id, ref, drawn.version === 1 ? `drew ${drawn.title}` : `changed ${drawn.title}`),
						};
					},
					context,
				);

				const wrong = [drawing.html, drawing.edits, drawing.width, drawing.height, drawing.look].every(
					(each) => each === undefined,
				)
					? []
					: await wrongWith(screen, done.mockup, api, context);

				return answered({ ...done, wrong });
			},
		}),
		defineTool({
			name: "style",
			description:
				"Changes the look of all plain screens at once: another `style`, or other `values`. `values` replaces the " +
				"ones tried before. To keep values for the whole project, write them to its design system.",
			parameters: obj({ ...STYLE_ARGS, mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, style, values }, _api, context) =>
				answered(
					await on(
						mockup,
						async (_ref, ctx, id) => {
							await (await lookAt(id, ctx)).restyle(
								{
									...(style === undefined ? {} : { from: wantedLook(style, "work") }),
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
				"How to draw well, and what with: tokens, parts, rules, good screens. The first `screen` waits for it. Then " +
				"read the good screen nearest to yours whole with `screen`, and draw from that.",
			parameters: obj({ mockup: Which, ...LOOK_ARGS }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, ...asked }, { conversationId }, context) =>
				answered(
					await reading(
						mockup,
						async (_ref, ctx, id) => {
							const style = await styleAt(id, ctx);
							const how = Object.keys(asked).length === 0 ? howTo(conversationId, "plain") : "";

							return how + studio().brief(style, asked);
						},
						context,
					),
				),
		}),
		defineTool({
			name: "see",
			description:
				"A picture of a screen as people see it, and what is wrong with it. Always see a screen before you say it is " +
				"done, and fix what looks weak. Show it to yourself with `image(result.image)`; never print its `data`.",
			parameters: obj({
				screen: ScreenId,
				other: opt(described(bool(), "The look's other version: dark where it is light.")),
				mockup: Which,
			}),
			structuredOutputSchema: obj({ image: Image, wrong: Wrong }),
			execute: async ({ mockup, screen: id, other }, api, context) => {
				const { seen, wrong } = await seeing(mockup, id, other === true, api, context);

				return answered({ image: imageOf(seen), wrong });
			},
		}),
		defineTool({
			name: "check",
			description:
				"Compares a page you built with its screen, part by part. " +
				"People see the result in the mockup. Give the built page's `url`; without one it takes the page the session's " +
				"browser is at, for pages behind a sign-in. Fix what differs and check again until only what you meant is left.",
			parameters: obj({
				screen: ScreenId,
				url: opt(described(str({ min: 1, max: 2000 }), "Where the built page runs, as this machine reaches it.")),
				mockup: Which,
			}),
			structuredOutputSchema: obj({ parts: int(), differ: arr(str()), image: Image }),
			execute: async ({ mockup, screen: id, url }, api, context) => {
				const eyes = eyesOf(api, context);
				const { workspace } = here.info.value;

				const { screen, html, labels } = await on(
					mockup,
					async (ref, ctx, at) => {
						const wanted = found(ref.screens.value, id);
						const tokens = (await styleAt(at, ctx)).look?.tokens ?? [];

						return {
							screen: wanted,
							labels: new Map(
								tokens.filter(({ kind }) => kind === "colour").map(({ name, label }) => [name, label]),
							),
							...(await sightOf(ref, at, wanted, false, ctx)),
						};
					},
					context,
				);

				const conversation = conversationKey(api.conversationId);

				const sight: Sight =
					url === undefined ? { kind: "browser", name: browserOf(workspace, conversation) } : { kind: "url", url };

				const size = sizeOf(screen);
				const drawn = await eyes.look({ kind: "document", html }, size, [...labels.keys()]);
				const built: Seen = await eyes.look(sight, size);
				const { parts, differences } = compare(drawn.page, built.page, labels);

				await on(
					mockup,
					async (ref, ctx) =>
						ref.check(
							{
								check: {
									screen: id,
									version: screen.version,
									url: url ?? "",
									at: epochNow(),
									parts,
									...size,
									differences,
								},
								picture: `data:image/png;base64,${built.picture}`,
							},
							ctx,
						),
					context,
				);

				return answered({
					parts,
					differ: differences.map(differenceText),
					image: imageOf(built),
				});
			},
		}),
		defineTool({
			name: "show",
			description:
				"Ends a round: leaves a card of what you drew since people last wrote. Call it once, when all is right.",
			parameters: obj({ mockup: Which }),
			structuredOutputSchema: obj({ mockup: MockupId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ mockup }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => ({
							...did(id, ref, "shown"),
							told: { mockup: id, ...(await ref.leaveCard({}, ctx)) },
						}),
						context,
					),
				),
		}),
		defineTool({
			name: "start",
			description:
				"Says which screens you are about to change, before you write them: people see that on them. Skip it when " +
				"you write them at once.",
			parameters: obj({ screens: arr(ScreenId, { min: 1, max: 50 }), mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, screens }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx) => {
							await ref.start({ screens }, ctx);

							return "started";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "read",
			description:
				"What is on a mockup: pages, screens (without their HTML), notes, comments and picks, with their ids. With " +
				"`comment`, that one's thread: its first words and the `last` ones, 30 unless you say.",
			parameters: obj({
				comment: opt(RowId),
				last: opt(int({ min: 1, max: THREAD_MAX })),
				mockup: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ mockup, ...asked }, _api, context) =>
				answered(
					await reading(
						mockup,
						async (ref, ctx, id) => {
							const at = { workspace: here.info.value.workspace, artifact: id, kind: MockupKind.name };
							const said = await commentsText(at, asked, ctx);

							return (asked.comment === undefined ? [outline(ref), ...said] : said).join("\n");
						},
						context,
					),
				),
		}),
		defineTool({
			name: "source",
			description: "A screen's HTML, as it is now or as an earlier version was.",
			parameters: obj({ screen: ScreenId, version: opt(int({ min: 1 })), mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, ...asked }, _api, context) =>
				answered(await reading(mockup, async (ref, ctx) => (await ref.source(asked, ctx)).html, context)),
		}),
		defineTool({
			name: "reply",
			description:
				"Answers a comment, in a line: what you did, or why not. People look at it then, and close it themselves.",
			parameters: obj({ comment: RowId, text: Words, mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, comment, text }, _api, context) =>
				answered(
					await on(
						mockup,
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
				"Puts a question of yours on a part of a screen, where people answer it. For what you can't decide and can " +
				"go on without.",
			parameters: obj({
				screen: ScreenId,
				part: opt(described(str({ min: 1, max: 120 }), "The part's `data-name`. Omit for the whole screen.")),
				text: Words,
				mockup: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ mockup, screen, part, text }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							found(ref.screens.value, screen);

							if (part !== undefined) {
								await named(ref, screen, part, ctx);
							}

							await (await talkOf(id, ctx)).comment(
								{
									id: uuidv7(),
									on: screen,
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
			name: "note",
			description:
				"Puts a sticky note beside a screen's section: why you did it so, what you left out, what is a guess. One " +
				"thought, two sentences at most. With `note`, changes that one; without `text`, removes it.",
			parameters: obj({
				screen: opt(described(ScreenId, "The note stands beside this screen's section.")),
				text: opt(Words),
				note: opt(described(RowId, "An existing note's id.")),
				mockup: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ mockup, screen, text, note }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx) => {
							if (note !== undefined && text === undefined) {
								await ref.removeNote({ id: note }, ctx);

								return "removed a note";
							}

							const beside = screen === undefined ? undefined : found(ref.screens.value, screen);

							if (text === undefined || (note === undefined && beside === undefined)) {
								throw invalid("args", "A new note needs its `text` and the `screen` it stands beside.");
							}

							const place = beside === undefined ? {} : { page: beside.page, section: beside.section };
							await ref.note({ id: note ?? uuidv7(), text, ...place }, ctx);

							return note === undefined ? "left a note" : "changed a note";
						},
						context,
					),
				),
		}),
		defineTool({
			name: "page",
			description: "Renames a page, or removes it with all its screens. A page is made by its first screen.",
			parameters: obj({
				page: described(Title, "The page's title now."),
				title: opt(described(Title, "Its new title.")),
				remove: opt(bool()),
				mockup: Which,
			}),
			structuredOutputSchema: str(),
			execute: async ({ mockup, page, title, remove }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx) => {
							if (remove === true) {
								await ref.removePage({ page }, ctx);

								return `removed the page ${page}`;
							}

							if (title === undefined) {
								throw invalid("args", "Give the page's new `title`, or `remove: true`.");
							}

							await ref.renamePage({ page, title }, ctx);

							return `renamed the page to ${title}`;
						},
						context,
					),
				),
		}),
		defineTool({
			name: "remove",
			description:
				"Removes a screen, with the comments on it. An option people didn't pick may stay: they may come back to it.",
			parameters: obj({ screen: ScreenId, mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, screen }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx) => {
							const { title } = found(ref.screens.value, screen);
							await ref.removeScreen({ screen }, ctx);

							return `removed ${title}`;
						},
						context,
					),
				),
		}),
		defineTool({
			name: "parts",
			description:
				"How to draw a Pi Roam plugin, and Pi Roam's own parts for it. With `parts`, those with their attributes.",
			parameters: obj({ parts: opt(arr(str({ min: 1, max: 80 }), { max: 30 })) }),
			structuredOutputSchema: str(),
			execute: async ({ parts }, { conversationId }) =>
				Promise.resolve(answered((parts === undefined ? howTo(conversationId, "roam") : "") + partsText(parts))),
		}),
	];
}

function sizeOf({ look, width, height }: Screen): { readonly width: number; readonly height: number } {
	return look === "roam" ? ROAM_SIZE : { width, height };
}

/** The Browser plugin's name for a conversation's browser. */
function browserOf(workspace: WorkspaceId, conversation: string): string {
	return conversation === "1" ? `pi-${workspace}` : `pi-${workspace}-${conversation}`;
}

function differenceText({ part, built, mockup }: Difference): string {
	return built === "" ? `${part}: not there` : `${part}: ${built}; the mockup has ${mockup}`;
}

async function named(ref: Edit, screen: string, part: string, ctx: Ctx<PiRoamPrincipal>): Promise<void> {
	const { html } = await ref.source({ screen }, ctx);

	if (!html.includes(`data-name="${part}"`)) {
		throw invalid("args", `No part of "${screen}" has \`data-name="${part}"\`.`);
	}
}

function found(screens: readonly Screen[], id: string): Screen {
	const screen = screens.find((each) => each.id === id);

	if (screen === undefined) {
		throw invalid("args", `There is no screen "${id}" on this mockup.`);
	}

	return screen;
}

function outline(ref: Read): string {
	const screens = ref.screens.value;

	const sections = (page: string): string[] =>
		[
			...Map.groupBy(
				screens.filter((screen) => screen.page === page),
				({ section }) => section,
			),
		].flatMap(([section, row]) => [
			`  "${section}"`,
			...row.map(({ id, option, title, width, height, look, version, faults }) =>
				[
					`    ${id}: ${option === undefined ? "" : `${option}, `}${title}, ${String(width)}x${String(height)}`,
					`, ${look}, version ${String(version)}`,
					faults.length === 0 ? "" : `. Wrong: ${faults.join("; ")}`,
				].join(""),
			),
			...ref.notes.value
				.filter((note) => note.page === page && note.section === section)
				.map(({ id, by, text }) => `    note ${id} by ${by.name}: ${text}`),
		]);

	return [
		`"${ref.name.value}", round ${String(ref.round.value)}`,
		...ref.pages.value.flatMap(({ id, title }) => [`Page "${title}"`, ...sections(id)]),
		...ref.picks.value.map(({ section, screen, by }) => `${by.name} picked ${screen} in "${section}"`),
	].join("\n");
}
