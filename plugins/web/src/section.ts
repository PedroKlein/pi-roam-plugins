// What people want of the session's sources, in its agents' prompt; without any wish, no text.
import { agentTool, type SessionId } from "@earendil-works/pi-roam/v1";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import { type Source, Sources, WebKind } from "../contract.ts";

const LISTED_MAX = 20;

export function wishesSection(session: SessionId): PromptSection {
	return {
		key: "pedroklein-web",
		render: async (_request, context) => {
			const sources = await chord(async (ctx) => (await ctx.get(Sources, { session })).sources.value, context);
			const pages = sources.filter(({ asked, url }) => asked !== undefined && url !== "");
			const words = sources.filter(({ asked, url }) => asked !== undefined && url === "");
			const dropped = sources.filter((source) => source.dropped);

			const parts = [
				...listed(
					`A person wants you to read these pages, with ${agentTool(WebKind.name, "read")}:`,
					pages,
					({ url }) => url,
				),
				...listed(
					`A person wants you to search the web for these, with ${agentTool(WebKind.name, "search")} and exactly these words:`,
					words,
					({ title }) => title,
				),
				...listed("A person dropped these pages. Don't use, cite or mention them:", dropped, ({ url }) => url),
			];

			return parts.length === 0 ? undefined : ["Sources in this session.", ...parts].join("\n");
		},
	};
}

const listed = (heading: string, sources: readonly Source[], line: (source: Source) => string): string[] =>
	sources.length === 0 ? [] : [heading, ...sources.slice(-LISTED_MAX).map((source) => `- ${line(source)}`)];
