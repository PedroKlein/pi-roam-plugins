// The prompt sections: every config folder above the session (its skills, references and connections; its
// instructions.md reaches the prompt as a native Instructions item the plugin keeps), outermost first; the nearest
// workstream's memory, with the workstreams it sits in; its repos with their local folders.
import { withTicks } from "@earendil-works/pi-roam/v1";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import type { ConfigKind, MemoryKind, ReposKind } from "../contract.ts";

const REPOS_TTL_MS = 60_000;

/** Each config folder above, outermost first: its instructions and its skills. */
export function configSection(things: readonly HeldThing<typeof ConfigKind>[]): PromptSection {
	return {
		key: "pedroklein-places-config",
		render: async (_input, context) => {
			const parts: string[] = [];

			for (const { ref } of things) {
				const read = withTicks(ref, "read");

				if (read === undefined || read.folder.value === "") {
					continue;
				}

				const { skills, references, connections } = await chord(async (ctx) => read.prompt(ctx), context);

				if (skills.length === 0 && (references ?? []).length === 0 && (connections ?? []).length === 0) {
					continue;
				}

				parts.push(`# From config folder ${read.folder.value}`);

				const offered = skills.filter((s) => s.manual !== true);
				const manual = skills.filter((s) => s.manual === true);

				if (offered.length > 0) {
					parts.push(
						"",
						"Skills (read a skill's file with the read tool when a task matches its description):",
						...offered.map((s) => `- ${s.name}: ${s.description} (${s.path})`),
					);
				}

				if (manual.length > 0) {
					parts.push(
						"",
						"Skills only for when the person asks for one by name (never pick these yourself):",
						...manual.map((s) => `- ${s.name} (${s.path})`),
					);
				}

				parts.push(...linkLines(references ?? [], connections ?? []), "");
			}

			return parts.length === 0 ? undefined : parts.join("\n").trim();
		},
	};
}

/** Lines for references (with their folders) and connections; none when there are neither. */
function linkLines(
	references: readonly { repo: string; reason: string; path: string }[],
	connections: readonly { from: string; to: string; kind: string; note: string }[],
): string[] {
	const lines: string[] = [];

	if (references.length > 0) {
		lines.push(
			"",
			"References (repos to read for context, not to change):",
			...references.map(
				(r) =>
					`- ${r.repo}: ${r.path === "" ? "`repos` doesn't find it on this machine" : r.path}` +
					(r.reason === "" ? "" : ` (${r.reason})`),
			),
		);
	}

	if (connections.length > 0) {
		lines.push(
			"",
			"Connections:",
			...connections.map((c) => `- ${c.from} ${c.kind} ${c.to}${c.note === "" ? "" : `: ${c.note}`}`),
		);
	}

	return lines;
}

/** The nearest workstream's memory, and the workstreams it sits in. */
export function memorySection(things: readonly HeldThing<typeof MemoryKind>[]): PromptSection {
	return {
		key: "pedroklein-places-memory",
		render: () => {
			const nearest = things.at(-1);
			const read = nearest === undefined ? undefined : withTicks(nearest.ref, "read");

			if (nearest === undefined || read === undefined) {
				return undefined;
			}

			const text = read.text.value.trim();
			const outer = things.slice(0, -1).map((t) => t.workspace);

			const lines = [
				"# Workstream memory",
				"What earlier sessions of this workstream learned. When you learn something a later session needs " +
					"(a decision, a convention, where things are), rewrite it with pedroklein__places__tools__remember; " +
					"keep it short.",
				"",
				text === "" ? "(empty so far)" : text,
			];

			if (outer.length > 0) {
				lines.push(
					"",
					`This workstream sits inside workstreams ${outer.join(", ")} (outermost first). Their memory and repos ` +
						"aren't shown here: read them with pedroklein__places__tools__read({ workstream }) when you need more.",
				);
			}

			return lines.join("\n");
		},
	};
}

/** The nearest workstream's repos, each with its local folder (asked again at most once a minute). */
export function reposSection(things: readonly HeldThing<typeof ReposKind>[]): PromptSection {
	let cache: { readonly at: number; readonly key: string; readonly text: string } | undefined;

	return {
		key: "pedroklein-places-repos",
		render: async (_input, context) => {
			const nearest = things.at(-1);
			const read = nearest === undefined ? undefined : withTicks(nearest.ref, "read");

			if (nearest === undefined || read === undefined) {
				return undefined;
			}

			const repos = [...read.repos.value];
			const references = [...read.references.value];
			const connections = [...read.connections.value];
			const key = JSON.stringify([repos, references, connections]);

			if (cache?.key === key && Date.now() - cache.at < REPOS_TTL_MS) {
				return cache.text;
			}

			const edit = withTicks(nearest.ref, "edit");

			const local =
				edit === undefined
					? []
					: await chord(async (ctx) => edit.local({ query: "" }, ctx), context).catch(() => []);

			const pathOf = (repo: string): string => local.find((l) => l.identity === repo)?.path ?? "";

			const lines = repos.map((repo) => {
				const path = pathOf(repo);

				return path === "" ? `- ${repo}: \`repos\` doesn't find it on this machine` : `- ${repo}: ${path}`;
			});

			const text = [
				"# Workstream repos",
				"The repos this workstream works on, with their local folders. Work in a repo's folder or a worktree " +
					"(`repos wt`). Change the list with pedroklein__places__tools__track / __untrack; references (repos " +
					"to read, not change) with __reference / __unreference; how repos relate with __connect / __disconnect.",
				"",
				...(lines.length === 0 ? ["(none yet)"] : lines),
				...linkLines(
					references.map((r) => ({ ...r, path: pathOf(r.repo) })),
					connections,
				),
			].join("\n");

			cache = { at: Date.now(), key, text };

			return text;
		},
	};
}
