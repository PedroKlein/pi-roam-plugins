// The agents' tools on a session's mockups: one screen, note or answer at a time, never the whole canvas.
import {
	agentTool,
	arr,
	bool,
	type Ctx,
	described,
	idOf,
	int,
	invalid,
	obj,
	opt,
	type PiRoamPrincipal,
	str,
	ThingsList,
	until,
	uuidv7,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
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
import { MockupId, MockupKind, RowId, type Screen, ScreenDraft, ScreenId, Title, Words } from "../contract.ts";
import { partsText } from "./roam-parts.ts";
import type { RunOf } from "./section.ts";
import { subjectOf, Told } from "./told.ts";

const Which = opt(described(MockupId, "The mockup's id. Omit for this session's own, its newest."));

const Did = obj({ mockup: MockupId, name: str(), did: str() });

type Edit = Awaited<ReturnType<typeof open>>["ref"];

async function open(mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) {
	return { mockup, ref: await getThingWith(MockupKind, mockup, "edit", ctx) };
}

export function mockupTools({ here }: SessionObjects, runOf: RunOf): readonly CodeModeTool[] {
	const on = async <T>(
		mockup: MockupId | undefined,
		act: (ref: Edit, ctx: Ctx<PiRoamPrincipal>, id: MockupId) => Promise<T>,
		context: Parameters<typeof chord>[1],
	): Promise<T> =>
		chord(async (ctx) => {
			const id = mockup ?? (await newest(here.info.value.workspace, ctx));
			const { ref } = await open(id, ctx);

			return act(ref, ctx, id);
		}, context);

	const did = (id: MockupId, ref: Edit, text: string) => ({ mockup: id, name: ref.name.value, did: text });

	return [
		defineTool({
			name: "make",
			description:
				"Makes an empty mockup in this session and answers its id. It opens for the person with its first screen, and " +
				"leaves a card in the conversation. Only for a new subject: go on with the one there is otherwise. " +
				MAKER_NOTE,
			parameters: obj({ title: described(Title, 'What it is of, in a few words, such as "Hut booking".') }),
			structuredOutputSchema: obj({ mockup: MockupId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ title }, { conversationId }, context) =>
				answered(
					await chord(async (ctx) => {
						const id = await makeAsAgents(here, undefined, MockupKind, { name: title, input: {} }, ctx);
						const run = await runOf(conversationId, context);

						// Its first round is this run's: what is drawn later in it isn't new to anyone.
						if (run !== undefined) {
							await (await open(id, ctx)).ref.hear({ run }, ctx);
						}

						return { mockup: id, name: title, did: "made", told: { mockup: id, round: 1 } };
					}, context),
				),
		}),
		defineTool({
			name: "screen",
			description:
				"Draws one screen, or changes one: people see it at once. Give `html` for a new one, `edits` for a small " +
				"change, and only what changes otherwise.",
			parameters: obj({ ...ScreenDraft, mockup: Which }),
			structuredOutputSchema: Did,
			execute: async ({ mockup, ...drawing }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							const { title, version } = await ref.draw(drawing, ctx);

							return did(id, ref, version === 1 ? `drew ${title}` : `changed ${title}`);
						},
						context,
					),
				),
		}),
		defineTool({
			name: "show",
			description:
				"Leaves a card of what you drew since people last wrote, which opens the mockup. Call it once, when you are " +
				"done with a later round.",
			parameters: obj({ mockup: Which }),
			structuredOutputSchema: obj({ mockup: MockupId, name: str(), did: str(), told: Told }),
			subject: subjectOf,
			execute: async ({ mockup }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, _ctx, id) =>
							Promise.resolve({ ...did(id, ref, "shown"), told: { mockup: id, round: ref.round.value } }),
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
			structuredOutputSchema: Did,
			execute: async ({ mockup, screens }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							await ref.start({ screens }, ctx);

							return did(id, ref, "started");
						},
						context,
					),
				),
		}),
		defineTool({
			name: "read",
			description:
				"What is on a mockup: pages, screens (without their HTML), notes, comments and picks, with their ids.",
			parameters: obj({ mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup }, _api, context) =>
				answered(await on(mockup, async (ref) => Promise.resolve(outline(ref)), context)),
		}),
		defineTool({
			name: "source",
			description: "A screen's HTML, as it is now or as an earlier version was.",
			parameters: obj({ screen: ScreenId, version: opt(int({ min: 1 })), mockup: Which }),
			structuredOutputSchema: str(),
			execute: async ({ mockup, ...asked }, _api, context) =>
				answered(await on(mockup, async (ref, ctx) => (await ref.source(asked, ctx)).html, context)),
		}),
		defineTool({
			name: "reply",
			description:
				"Answers a comment, in a line: what you did, or why not. `resolved` closes it: leave that to the person " +
				"unless they said it is fine.",
			parameters: obj({ comment: RowId, text: Words, resolved: opt(bool()), mockup: Which }),
			structuredOutputSchema: Did,
			execute: async ({ mockup, comment, text, resolved }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							await ref.reply({ comment, text }, ctx);

							if (resolved === true) {
								await ref.resolve({ comment, resolved }, ctx);
							}

							return did(id, ref, "answered a comment");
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
			structuredOutputSchema: Did,
			execute: async ({ mockup, screen, part, text }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							if (part !== undefined) {
								await named(ref, screen, part, ctx);
							}

							await ref.comment(
								{
									id: uuidv7(),
									screen,
									part: { name: part ?? "", path: part === undefined ? "" : "named", text: "" },
									spot: { x: 1, y: 0 },
									text,
								},
								ctx,
							);

							return did(id, ref, "asked a question");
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
			structuredOutputSchema: Did,
			execute: async ({ mockup, screen, text, note }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							if (note !== undefined && text === undefined) {
								await ref.removeNote({ id: note }, ctx);

								return did(id, ref, "removed a note");
							}

							const beside = screen === undefined ? undefined : found(ref.screens.value, screen);

							if (text === undefined || (note === undefined && beside === undefined)) {
								throw invalid("args", "A new note needs its `text` and the `screen` it stands beside.");
							}

							const place = beside === undefined ? {} : { page: beside.page, section: beside.section };
							await ref.note({ id: note ?? uuidv7(), text, ...place }, ctx);

							return did(id, ref, note === undefined ? "left a note" : "changed a note");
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
			structuredOutputSchema: Did,
			execute: async ({ mockup, page, title, remove }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							if (remove === true) {
								await ref.removePage({ page }, ctx);

								return did(id, ref, `removed the page ${page}`);
							}

							if (title === undefined) {
								throw invalid("args", "Give the page's new `title`, or `remove: true`.");
							}

							await ref.renamePage({ page, title }, ctx);

							return did(id, ref, `renamed the page to ${title}`);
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
			structuredOutputSchema: Did,
			execute: async ({ mockup, screen }, _api, context) =>
				answered(
					await on(
						mockup,
						async (ref, ctx, id) => {
							const { title } = found(ref.screens.value, screen);
							await ref.removeScreen({ screen }, ctx);

							return did(id, ref, `removed ${title}`);
						},
						context,
					),
				),
		}),
		defineTool({
			name: "parts",
			description:
				'Pi Roam\'s own parts for a screen with `look: "roam"`: without `parts`, every tag with what it is for; ' +
				"with it, those with their attributes.",
			parameters: obj({ parts: opt(arr(str({ min: 1, max: 80 }), { max: 30 })) }),
			structuredOutputSchema: str(),
			execute: async ({ parts }) => Promise.resolve(answered(partsText(parts))),
		}),
	];
}

async function newest(workspace: WorkspaceId, ctx: Ctx<PiRoamPrincipal>): Promise<MockupId> {
	const { list } = await ctx.get(ThingsList, { workspace, kind: MockupKind.name, from: "" });
	const { rows } = await until(list, () => true, ctx);
	const row = rows.at(-1);
	const id = row === undefined ? undefined : idOf(MockupKind, row);

	if (id === undefined) {
		throw invalid("args", `This session has no mockup yet: make one with ${agentTool(MockupKind.name, "make")}.`);
	}

	return id;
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

function outline(ref: Edit): string {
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
		...ref.comments.value.map(
			({ id, screen, part, said, resolved }) =>
				`Comment ${id} on ${part.name || "the whole"} of ${screen}${resolved ? " (resolved)" : ""}: ${said
					.map(({ by, text }) => `${by.name}: ${text}`)
					.join(" / ")}`,
		),
		...ref.picks.value.map(({ section, screen, by }) => `${by.name} picked ${screen} in "${section}"`),
	].join("\n");
}
