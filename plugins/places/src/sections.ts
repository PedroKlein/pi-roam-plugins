// The prompt sections: every config folder above the session (instructions, then skills), outermost first; the nearest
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

				const { instructions, skills } = await chord(async (ctx) => read.prompt(ctx), context);
				parts.push(`# From config folder ${read.folder.value}`);

				if (instructions.trim() !== "") {
					parts.push(instructions.trim());
				}

				if (skills.length > 0) {
					parts.push(
						"",
						"Skills (read a skill's file with the read tool when a task matches its description):",
						...skills.map((s) => `- ${s.name}: ${s.description} (${s.path})`),
					);
				}

				parts.push("");
			}

			return parts.length === 0 ? undefined : parts.join("\n").trim();
		},
	};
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
			const key = repos.join("\n");

			if (cache?.key === key && Date.now() - cache.at < REPOS_TTL_MS) {
				return cache.text;
			}

			const edit = withTicks(nearest.ref, "edit");

			const local =
				edit === undefined
					? []
					: await chord(async (ctx) => edit.local({ query: "" }, ctx), context).catch(() => []);

			const lines = repos.map((repo) => {
				const found = local.find((l) => l.identity === repo);

				return found === undefined
					? `- ${repo}: not on this machine (\`repos clone\` it)`
					: `- ${repo}: ${found.path}`;
			});

			const text = [
				"# Workstream repos",
				"The repos this workstream works on, with their local folders. Work in a repo's folder or a worktree " +
					"(`repos wt`). Change the list with pedroklein__places__tools__track / __untrack.",
				"",
				...(lines.length === 0 ? ["(none yet)"] : lines),
			].join("\n");

			cache = { at: Date.now(), key, text };

			return text;
		},
	};
}
