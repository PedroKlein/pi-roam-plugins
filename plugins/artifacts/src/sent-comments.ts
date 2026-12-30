// The comments a message brings, as Pi reads them: being read with it is what sends them.
import { agentKind, agentTool, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { mentionExpander } from "@earendil-works/pi-roam/v1/worker/mentions";
import { CommentsMention } from "../share/contract.ts";
import { type KindInWords, talkAbout, threadText, whereOf } from "../share/worker.ts";

export function sentComments(self: FacetSelf, kinds: () => readonly KindInWords[]): void {
	mentionExpander(self, CommentsMention, {
		ids: ({ kind, artifact }) => [
			["kind", agentKind(kind)],
			["thing", artifact],
		],
		available: async (subject, _at, ctx) => ({
			kind: (await talkAbout(subject, ctx)) === undefined ? "unavailable" : "readable",
		}),
		expand: async (subject, _at, budget, ctx) => {
			const { artifact, comments } = subject;
			const kind = kinds().find((each) => each.kind === subject.kind);
			const talk = await talkAbout(subject, ctx);

			if (kind === undefined || talk === undefined) {
				return { kind: "unavailable" };
			}

			const { name, piece } = await kind.describe(artifact, ctx);
			const texts: string[] = [];
			const left: string[] = [];
			let bytes = 0;
			let lines = 0;

			for (const { id, on, part, thread } of await talk.send({ comments }, ctx)) {
				const text = `Comment ${id} on ${whereOf(part, piece(on))}:\n${threadText(kind.kind, id, thread)}`;
				bytes += Buffer.byteLength(text) + 1;
				lines += text.split("\n").length;

				if (bytes > budget.bytes || lines > budget.lines) {
					left.push(id);
				} else {
					texts.push(text);
				}
			}

			const text = texts.join("\n") || "Nothing new: these comments were sent before, or are resolved.";
			const read = agentTool(kind.kind, "read");
			const cut = `more comments: ${left.join(", ")}; ${read}({ ${agentKind(kind.kind)}: "${artifact}", comment }) gives each`;

			return {
				kind: "expanded",
				attributes: [["name", name]],
				content: [{ type: "text", text }],
				...(left.length === 0 ? {} : { cut }),
			};
		},
	});
}
