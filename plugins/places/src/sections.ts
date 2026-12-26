// The prompt sections: every config folder above the session (its skills, in Roam's own skills format; its references
// and connections; its instructions.md reaches the prompt as a native Instructions item the plugin keeps), outermost first; the nearest
// workstream's memory, with the workstreams it sits in; its repos with their local folders.

import type { Static } from "@earendil-works/pi-roam/v1";
import { withTicks } from "@earendil-works/pi-roam/v1";
import { chord, type PromptSection } from "@earendil-works/pi-roam/v1/worker";
import type { HeldThing } from "@earendil-works/pi-roam/v1/worker/harness";
import { getThingWith } from "@earendil-works/pi-roam/v1/worker/harness";
import {
	type Around,
	type ConfigKind,
	IndexKind,
	type LinkReference,
	type MemoryKind,
	type ReposKind,
} from "../contract.ts";
import { held } from "./held.ts";

const REPOS_TTL_MS = 60_000;

/** Every config folder's skills, outermost first (of one name the nearest folder's), as Roam's own skills section. */
export function skillsSection(things: readonly HeldThing<typeof ConfigKind>[]): PromptSection {
	return {
		key: "pedroklein-places-skills",
		tag: false,
		render: async (_input, context) => {
			const byName = new Map<
				string,
				{ readonly name: string; readonly description: string; readonly path: string }
			>();

			for (const { ref } of things) {
				const read = withTicks(ref, "read");

				if (read === undefined || read.folder.value === "") {
					continue;
				}

				const { skills } = await chord(async (ctx) => read.prompt(ctx), context);

				for (const skill of skills.filter((s) => s.description !== "")) {
					byName.delete(skill.name);
					byName.set(skill.name, skill);
				}
			}

			return byName.size === 0 ? undefined : skillsText([...byName.values()]);
		},
	};
}

/** `skills` as pi lists them for a model with the read tool (`formatSkillsForPrompt`). */
function skillsText(
	skills: readonly { readonly name: string; readonly description: string; readonly path: string }[],
): string {
	return [
		"The following skills provide specialized instructions for specific tasks.",
		"Use the read tool to load a skill's file when the task matches its description.",
		"Resolve relative paths against the skill's directory (parent of SKILL.md). Use absolute paths in tool calls.",
		"",
		"<available_skills>",
		...skills.flatMap((skill) => [
			"  <skill>",
			`    <name>${escapeXml(skill.name)}</name>`,
			`    <description>${escapeXml(skill.description)}</description>`,
			`    <location>${escapeXml(skill.path)}</location>`,
			"  </skill>",
		]),
		"</available_skills>",
	].join("\n");
}

function escapeXml(text: string): string {
	return text
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

/** Each config folder above, outermost first: its references, links and connections. */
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

				const {
					references = [],
					links = [],
					connections = [],
				} = await chord(async (ctx) => read.prompt(ctx), context);

				if (references.length + links.length + connections.length === 0) {
					continue;
				}

				parts.push(`# From config folder ${read.folder.value}`, ...linkLines(references, links, connections), "");
			}

			return parts.length === 0 ? undefined : parts.join("\n").trim();
		},
	};
}

/** Lines for references (repos with their folders, then pages) and connections; none when there are none. */
function linkLines(
	references: readonly { repo: string; reason: string; path: string }[],
	links: readonly PageLink[],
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

	if (links.length > 0) {
		lines.push(
			"",
			"Links (pages to open when a task needs them):",
			...links.map(
				(l) =>
					`- ${l.name}${l.repo === undefined ? "" : `, about ${l.repo}`}: ${l.url}` +
					(l.reason === "" ? "" : ` (${l.reason})`),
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
			const nested = things.length > 1;

			if (held.memory !== undefined) {
				held.memory.shown = text;
			}

			const lines = [
				"# Workstream memory",
				"What earlier sessions of this workstream learned. When you learn something a later session needs " +
					"(a decision, a convention, where things are), rewrite it with pedroklein__places__tools__remember; " +
					"keep it short.",
				"",
				text === "" ? "(empty so far)" : text,
			];

			if (nested) {
				lines.push(
					"",
					"This workstream sits inside other workstreams, listed with your repos under " +
						'"Workstreams around this one"; read their memory with pedroklein__places__tools__read({ workstream }) ' +
						"when you need it.",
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
			const links = [...read.links.value];
			const connections = [...read.connections.value];
			const nearby = await chord(async (ctx) => aroundOf(nearest.thing, ctx), context);
			const key = JSON.stringify([repos, references, links, connections, nearby]);

			if (cache?.key === key && Date.now() - cache.at < REPOS_TTL_MS) {
				return cache.text;
			}

			const find = withTicks(nearest.ref, "find");

			const local =
				find === undefined
					? []
					: await chord(async (ctx) => find.local({ query: "" }, ctx), context).catch(() => []);

			const pathOf = (repo: string): string => local.find((l) => l.identity === repo)?.path ?? "";

			const lines = repos.map((repo) => {
				const path = pathOf(repo);

				return path === "" ? `- ${repo}: \`repos\` doesn't find it on this machine` : `- ${repo}: ${path}`;
			});

			const text = [
				"# Workstream repos",
				"The repos this workstream works on, with their local folders. Work in a repo's folder or a worktree " +
					"(`repos wt`). Change the list with pedroklein__places__tools__track / __untrack; references (repos " +
					"and pages to read, not change) with __reference / __unreference; how repos relate with __connect / __disconnect.",
				"",
				...(lines.length === 0 ? ["(none yet)"] : lines),
				...linkLines(
					references.map((r) => ({ ...r, path: pathOf(r.repo) })),
					links,
					connections,
				),
				...aroundLines(nearby, pathOf),
			].join("\n");

			cache = { at: Date.now(), key, text };

			return text;
		},
	};
}

type PageLink = Static<typeof LinkReference>;

type AroundValue = Static<typeof Around>;

type Neighbour = AroundValue["outer"][number];

const NO_LINKS = { links: [], connections: [] };

const NOBODY_AROUND: AroundValue = { outer: [], inner: [], referenced: [], connected: [] };

/** The workstreams around the one `repos` belongs to, from the index; none while it can't be read. */
async function aroundOf(repos: string, ctx: Parameters<typeof getThingWith>[3]): Promise<AroundValue> {
	if (held.index === undefined) {
		return NOBODY_AROUND;
	}

	try {
		return await (await getThingWith(IndexKind, held.index, "read", ctx)).around({ repos }, ctx);
	} catch {
		return NOBODY_AROUND;
	}
}

/** Each workstream around this one: how it relates, its repos with their folders, its references. */
function aroundLines(around: AroundValue, pathOf: (repo: string) => string): string[] {
	const block = (n: Neighbour, role: string, { links, connections }: Pick<Neighbour, "links" | "connections">) => [
		"",
		`## ${n.name} (${n.workstream}): ${n.reason === "" ? role : `${role}, ${n.reason}`}`,
		...n.repos.map((r) => `- ${r}: ${pathOf(r) === "" ? "`repos` doesn't find it on this machine" : pathOf(r)}`),
		...linkLines(
			n.references.map((r) => ({ ...r, path: pathOf(r.repo) })),
			links,
			connections,
		),
	];

	const blocks = [
		...around.outer.map((n) => block(n, "holds this one", n)),
		...around.inner.map((n) => block(n, "inside this one", NO_LINKS)),
		...around.referenced.map((n) => block(n, "referenced", NO_LINKS)),
	];

	const lines =
		blocks.length === 0
			? []
			: [
					"",
					"# Workstreams around this one",
					"Their repos are yours to work in too when a task reaches them. Read one's memory with " +
						"pedroklein__places__tools__read({ workstream }); add a workstream to read with " +
						"pedroklein__places__tools__reference({ workstream, reason }).",
					...blocks.flat(),
				];

	return [...lines, ...connectedLines(around.connected)];
}

/** The other workstreams that connect with this one: only what joins them, as an agent reads the rest when it needs it. */
function connectedLines(connected: readonly Neighbour[]): string[] {
	return connected.length === 0
		? []
		: [
				"",
				"# Workstreams connected with this one",
				"A change here can reach them, or theirs can reach you. Read one's repos and memory with " +
					"pedroklein__places__tools__read({ workstream }).",
				...connected.flatMap((n) => [
					"",
					`## ${n.name} (${n.workstream})${n.reason === "" ? "" : `: references this one, ${n.reason}`}`,
					...linkLines([], [], n.connections),
				]),
			];
}
