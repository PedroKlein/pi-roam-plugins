import { existsSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import { defineConfig, type MarkdownOptions } from "vitepress";
import { GROUPS, PLUGINS } from "./plugins.ts";

const repository = "https://github.com/PedroKlein/pi-roam-plugins";

/** Where a Markdown file of the repository is on the site. */
const pageOf = (file: string) =>
	file
		.replace(/^site\/index\.md$/, "index.md")
		.replace(/^README\.md$/, "install.md")
		.replace(/^plugins\/([^/]+)\/README\.md$/, "$1.md")
		.replace(/^plugins\/([^/]+)\/docs\//, "$1/");

// VitePress resolves relative links from the rewritten path, the READMEs' links go by where they are for GitHub.
const linksAsOnGitHub: MarkdownOptions["config"] = (md) => {
	md.core.ruler.push("links-as-on-github", ({ env, tokens }) => {
		const { realPath } = env as { realPath?: string };
		if (realPath === undefined) {
			return;
		}
		const folder = posix.dirname(posix.relative(posix.resolve(import.meta.dirname, "../.."), realPath));
		for (const token of tokens.flatMap((block) => block.children ?? [])) {
			const [, file, hash = ""] = /^(?!\w+:|\/)([^#]+\.md)(#.*)?$/.exec(token.attrGet("href") ?? "") ?? [];
			if (file !== undefined) {
				token.attrSet("href", `/${pageOf(posix.join(folder, file))}${hash}`);
			}
		}
	});
};

const folders = readdirSync(posix.join(import.meta.dirname, "../../plugins"));
const unfinished = folders.filter(
	(folder) =>
		!PLUGINS.some(({ id }) => id === folder) ||
		!existsSync(posix.join(import.meta.dirname, `theme/scenes/${folder}.ts`)),
);

if (unfinished.length > 0) {
	throw new Error(`Add to .vitepress/plugins.ts, with a scene in theme/scenes: ${unfinished.join(", ")}`);
}

const sidebar = GROUPS.map(({ name, plugins }) => ({
	text: name,
	items: plugins.map(({ id, name: text, pages }) => ({
		text,
		link: `/${id}`,
		items: pages?.map((page) => ({ ...page })),
	})),
}));

export default defineConfig({
	title: "Pi Roam plugins",
	description: `${PLUGINS.length} plugins for Pi Roam: see each one at work, what it is for and how to use it.`,
	base: "/pi-roam-plugins/",
	srcDir: "..",
	srcExclude: ["AGENTS.md", "**/CHANGELOG.md", "**/node_modules/**"],
	rewrites: pageOf,
	markdown: { config: linksAsOnGitHub },
	cleanUrls: true,
	themeConfig: {
		nav: [{ text: "Install", link: "/install#install-a-plugin" }],
		sidebar: [{ text: "Install and develop", link: "/install" }, ...sidebar],
		outline: "deep",
		search: { provider: "local" },
		socialLinks: [{ icon: "github", link: repository }],
		editLink: { pattern: `${repository}/edit/main/:path`, text: "Edit this page on GitHub" },
	},
	vite: {
		publicDir: false,
		// The pages are outside this folder, so they don't find its node_modules by themselves.
		resolve: {
			alias: [
				{
					find: /^vue(?=$|\/server-renderer$)/,
					replacement: posix.resolve(import.meta.dirname, "../node_modules/vue"),
				},
			],
		},
	},
});
