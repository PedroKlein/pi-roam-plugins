import { posix } from "node:path";
import { defineConfig, type MarkdownOptions } from "vitepress";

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

const groups = [
	{ text: "Start here", items: [{ text: "Guide", link: "/guide" }] },
	{
		text: "Decide and steer",
		items: [
			{ text: "Ask", link: "/ask" },
			{ text: "Plan", link: "/plan" },
			{ text: "Mockups", link: "/mockups" },
			{ text: "Presentations", link: "/presentations" },
			{ text: "Explainers", link: "/explainers" },
			{ text: "Artifacts", link: "/artifacts" },
			{ text: "Findings", link: "/findings" },
			{ text: "Tree", link: "/tree" },
			{ text: "Annotate", link: "/annotate" },
			{ text: "ADHD", link: "/adhd" },
		],
	},
	{
		text: "Let agents work, safely",
		items: [
			{ text: "Guard", link: "/guard" },
			{ text: "Sandboxes", link: "/sandboxes" },
			{ text: "Send work", link: "/send-work" },
			{ text: "Coordinator", link: "/coordinator" },
			{
				text: "Routines",
				link: "/routines",
				items: [
					{ text: "What starts a routine", link: "/routines/starts" },
					{ text: "Several steps", link: "/routines/steps" },
					{ text: "Where runs work", link: "/routines/where-runs-work" },
					{ text: "Routines in code", link: "/routines/in-code" },
				],
			},
			{ text: "Web", link: "/web" },
			{ text: "Browser", link: "/browser" },
			{ text: "Away", link: "/away" },
			{ text: "Pets", link: "/pets", items: [{ text: "Pet files", link: "/pets/pet-file" }] },
		],
	},
	{
		text: "Set up Pi your way",
		items: [
			{ text: "Places", link: "/places", items: [{ text: "place.json", link: "/places/place-json" }] },
			{ text: "Repos", link: "/repos" },
			{ text: "Terminal", link: "/terminal" },
			{ text: "Gateway", link: "/gateway" },
			{ text: "Titles", link: "/titles" },
			{ text: "OIDC sign-in", link: "/oidc" },
			{ text: "Themes", link: "/themes" },
			{ text: "Workbench", link: "/workbench" },
		],
	},
];

export default defineConfig({
	title: "Pi Roam plugins",
	description: "Twenty-eight plugins for Pi Roam: what each is for, how to use it, and pictures of it.",
	base: "/pi-roam-plugins/",
	srcDir: "..",
	srcExclude: ["AGENTS.md", "**/CHANGELOG.md", "**/node_modules/**"],
	rewrites: pageOf,
	markdown: { config: linksAsOnGitHub },
	cleanUrls: true,
	themeConfig: {
		nav: [{ text: "Install", link: "/install#install-a-plugin" }],
		sidebar: [{ text: "Install and develop", link: "/install" }, ...groups],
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
