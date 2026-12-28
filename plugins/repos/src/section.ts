// The repos the conversation's repo reads, in its prompt. A repo that reads nothing gets no text.
import { agentTool } from "@earendil-works/pi-roam/v1";
import type { PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { Listed } from "../contract.ts";
import { ReadsKind } from "../contract.ts";
import { type Held, readsAt, type WhereOf } from "./here.ts";
import { shortName } from "./identity.ts";

const tool = (verb: string): string => agentTool(ReadsKind.name, verb);

export function readsSection(things: readonly Held[], whereOf: WhereOf): PromptSection {
	return {
		key: "pedroklein-repos",
		render: async ({ conversationId }, context) => {
			const { at, clones } = await whereOf(conversationId, context);
			const { by, file, reads } = await readsAt(things, { at, by: clones?.by }, context);

			if (file?.problem !== undefined) {
				return `${shortName(by)} keeps the repos it reads in ${file.path}, which can't be used: ${file.problem}`;
			}

			if (reads.length === 0) {
				return undefined;
			}

			const lines = reads.map(async ({ listed }) =>
				clones === undefined
					? line(listed, "adding it again", tool("add"))
					: line({ ...listed, path: await clones.pathOf(listed.read, context) }, "searching it", tool("search")),
			);

			return [
				`Repos that ${shortName(by)} reads. Read these for context. Don't change them.`,
				"",
				...(await Promise.all(lines)),
				"",
				`Search their code with ${tool("search")}. Read the notes on one with ${tool("notes")} before you dig into it, ` +
					`and save what took you a while to find out with ${tool("note")}.`,
				...(file === undefined
					? []
					: [
							`${shortName(by)} keeps this list in ${file.path}. The tools change it there: commit it with your work.`,
						]),
			].join("\n");
		},
	};
}

function line({ read: { repo, version, reason }, path, uses, notes }: Listed, how: string, getting: string): string {
	return [
		`- ${repo}${version === undefined ? "" : ` at ${version}`}: ${path === "" ? "not on this machine yet" : path}`,
		`  ${reason}`,
		...(path === "" ? [`  Get it by ${how} with ${getting}.`] : []),
		...(uses === undefined
			? []
			: [`  This repo now uses ${uses}. Add it again at that version before you rely on it.`]),
		...(notes.length === 0 ? [] : [`  ${notes.length === 1 ? "1 note" : `${String(notes.length)} notes`}`]),
	].join("\n");
}
