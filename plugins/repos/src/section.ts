// The repos the conversation's repo reads, in its prompt. A repo that reads nothing gets no text.
import { agentTool } from "@earendil-works/pi-roam/v1";
import type { PromptSection } from "@earendil-works/pi-roam/v1/worker";
import { ReadsKind } from "../contract.ts";
import { type Held, type ReadHere, readsAt } from "./here.ts";
import { shortName } from "./identity.ts";
import type { FolderOf } from "./tools.ts";

const tool = (verb: string): string => agentTool(ReadsKind.name, verb);

export function readsSection(things: readonly Held[], folderOf: FolderOf): PromptSection {
	return {
		key: "pedroklein-repos",
		render: async ({ conversationId }, context) => {
			const { by, reads } = await readsAt(things, await folderOf(conversationId, context), context);

			if (reads.length === 0) {
				return undefined;
			}

			return [
				`Repos that ${shortName(by)} reads. Read these for context. Don't change them.`,
				"",
				...reads.map(line),
				"",
				`Search their code with ${tool("search")}. Read the notes on one with ${tool("notes")} before you dig into it, ` +
					`and save what took you a while to find out with ${tool("note")}.`,
			].join("\n");
		},
	};
}

function line({ read: { repo, version, reason }, checked: { path, uses }, notes }: ReadHere): string {
	return [
		`- ${repo}${version === undefined ? "" : ` at ${version}`}: ${path === "" ? "not on this machine yet" : path}`,
		`  ${reason}`,
		...(path === "" ? [`  Get it by adding it again with ${tool("add")}.`] : []),
		...(uses === undefined
			? []
			: [`  This repo now uses ${uses}. Add it again at that version before you rely on it.`]),
		...(notes.length === 0 ? [] : [`  ${notes.length === 1 ? "1 note" : `${String(notes.length)} notes`}`]),
	].join("\n");
}
