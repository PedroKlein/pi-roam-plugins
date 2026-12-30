// Comments as Pi reads them: with the message that brings them, and again when it asks for one.
import {
	agentKind,
	agentTool,
	type Ctx,
	type FacetSelf,
	isChordError,
	type PiRoamPrincipal,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { getThing } from "@earendil-works/pi-roam/v1/worker/harness";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import {
	CommentsMention,
	type Line,
	type MockupId,
	MockupKind,
	type Said,
	type Screen,
	type Thread,
} from "../contract.ts";

export function sentCommentsWorker(self: FacetSelf): void {
	mentionExpander(self, CommentsMention, {
		ids: ({ mockup }) => [
			["kind", agentKind(MockupKind.name)],
			["thing", mockup],
		],
		available: async ({ mockup }, _at, ctx) => ({
			kind: (await editing(mockup, ctx)) === undefined ? "unavailable" : "readable",
		}),
		expand: async ({ mockup, comments }, _at, budget, ctx) => {
			const ref = await editing(mockup, ctx);

			if (ref === undefined) {
				return { kind: "unavailable" };
			}

			const sent = await ref.send({ comments }, ctx);
			const read = agentTool(MockupKind.name, "read");
			const texts: string[] = [];
			const left: string[] = [];
			let bytes = 0;
			let lines = 0;

			for (const comment of sent) {
				const where = `${whereOf(comment.part)} of ${titleOf(ref.screens.value, comment.screen)}`;
				const text = `Comment ${comment.id} on ${where}:\n${threadText(comment.id, comment.thread)}`;
				bytes += Buffer.byteLength(text) + 1;
				lines += text.split("\n").length;

				if (bytes > budget.bytes || lines > budget.lines) {
					left.push(comment.id);
				} else {
					texts.push(text);
				}
			}

			const text = texts.join("\n") || "Nothing new: these comments were sent before, or are resolved.";
			const cut = `more comments: ${left.join(", ")}; ${read}({ mockup: "${mockup}", comment }) gives each`;

			return {
				kind: "expanded",
				attributes: [["name", ref.name.value]],
				content: [{ type: "text", text }],
				...(left.length === 0 ? {} : { cut }),
			};
		},
	});
}

export function whereOf({ name, path }: Line["part"]): string {
	return path === "" ? "the whole screen" : `the part "${name}"`;
}

/** A thread in the words of who wrote in it, Pi's as `you`. */
export function threadText(comment: string, { first, earlier, last }: Thread): string {
	const read = agentTool(MockupKind.name, "read");

	return [
		saidText(first),
		...(earlier === 0
			? []
			: [`(${String(earlier)} earlier replies left out; ${read}({ comment: "${comment}", last: 100 }) shows more)`]),
		...last.map(saidText),
	].join("\n");
}

export function titleOf(screens: readonly Screen[], id: string): string {
	const screen = screens.find((each) => each.id === id);

	return screen === undefined ? id : `${id} (${screen.option ?? screen.title})`;
}

function saidText({ by, text }: Said): string {
	return `${by.agent ? "you" : by.name}: ${text}`;
}

async function editing(mockup: MockupId, ctx: Ctx<PiRoamPrincipal>) {
	try {
		return withTicks(await getThing(MockupKind, mockup, ctx), "edit");
	} catch (error) {
		if (isChordError(error, "forbidden")) {
			return undefined;
		}

		throw error;
	}
}
