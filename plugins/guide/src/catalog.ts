// The plugins of this repository as Guide shows them. A plugin that isn't installed can't bring its own words, so they
// are here and in `messages.ts`.
import { type KindName, lit, oneOf, type Static, union } from "@earendil-works/pi-roam/v1";

export const PluginId = oneOf(
	"ask",
	"plan",
	"mockups",
	"presentations",
	"explainers",
	"artifacts",
	"findings",
	"tree",
	"annotate",
	"adhd",
	"guard",
	"sandboxes",
	"send-work",
	"pull-requests",
	"coordinator",
	"routines",
	"web",
	"browser",
	"away",
	"pets",
	"places",
	"repos",
	"terminal",
	"gateway",
	"titles",
	"oidc",
	"themes",
	"workbench",
);

/** A plugin by its folder's name. */
export type PluginId = Static<typeof PluginId>;

export const GROUPS = [
	{
		group: "decide",
		plugins: [
			"ask",
			"plan",
			"mockups",
			"presentations",
			"explainers",
			"artifacts",
			"findings",
			"tree",
			"annotate",
			"adhd",
		],
	},
	{
		group: "work",
		plugins: [
			"guard",
			"sandboxes",
			"send-work",
			"pull-requests",
			"coordinator",
			"routines",
			"web",
			"browser",
			"away",
			"pets",
		],
	},
	{ group: "own", plugins: ["places", "repos", "terminal", "gateway", "titles", "oidc", "themes", "workbench"] },
] as const satisfies readonly { readonly group: string; readonly plugins: readonly PluginId[] }[];

export const PLUGINS: readonly PluginId[] = GROUPS.flatMap(({ plugins }) => plugins);

export const isPlugin = (text: string): text is PluginId => PLUGINS.some((id) => id === text);

export const nameOf = (id: PluginId): string => `pedroklein.${id}`;

export const Need = oneOf(
	"gh",
	"docker",
	"agentBrowser",
	"mac",
	"swift",
	"themesCli",
	"reposCli",
	"git",
	"oidcLibrary",
);

/** A program or a system a plugin can't do without. */
export type Need = Static<typeof Need>;

export const NEEDS: Readonly<Partial<Record<PluginId, readonly Need[]>>> = {
	sandboxes: ["docker"],
	"pull-requests": ["gh"],
	mockups: ["agentBrowser"],
	presentations: ["agentBrowser"],
	explainers: ["agentBrowser"],
	browser: ["agentBrowser"],
	away: ["mac", "swift"],
	themes: ["themesCli"],
	places: ["reposCli"],
	repos: ["git", "reposCli"],
	oidc: ["oidcLibrary"],
};

/** The plugins that don't run without another one of these. */
export const BASES: Readonly<Partial<Record<PluginId, readonly PluginId[]>>> = {
	mockups: ["artifacts"],
	presentations: ["artifacts"],
	explainers: ["artifacts"],
};

/** The plugins that need something of the person before they are of use, as Guide lists them. */
export const SETUPS = [
	"sandboxes",
	"web",
	"browser",
	"mockups",
	"presentations",
	"explainers",
	"gateway",
	"places",
	"away",
	"themes",
	"repos",
	"oidc",
] as const satisfies readonly PluginId[];

export type SetupId = (typeof SETUPS)[number];

export const hasSetup = (id: PluginId): id is SetupId => (SETUPS as readonly PluginId[]).includes(id);

/** What has a picture on the page: each plugin, and the tour, also as a dark Pi shows it. */
export const Pictured = union([PluginId, lit("demo"), lit("demoDark")]);
export type Pictured = Static<typeof Pictured>;

/** The picture of its readme that shows what it does best, or one of Guide's own. */
export const PICTURES: Readonly<Record<Pictured, string>> = {
	demo: "guide/demo",
	demoDark: "guide/demo-dark",
	ask: "ask/form",
	plan: "plan/plan",
	mockups: "mockups/large",
	presentations: "presentations/large",
	explainers: "explainers/large",
	artifacts: "mockups/comments",
	findings: "findings/findings",
	tree: "tree/tree",
	annotate: "annotate/notes",
	adhd: "adhd/side",
	guard: "guide/card",
	sandboxes: "sandboxes/sandbox",
	coordinator: "coordinator/coordinator",
	routines: "routines/routines",
	web: "web/sources",
	browser: "browser/pane",
	"send-work": "send-work/page",
	"pull-requests": "pull-requests/list",
	away: "away/menu",
	pets: "pets/ask",
	places: "places/workstream",
	repos: "repos/page",
	terminal: "terminal/window",
	gateway: "guide/setup",
	titles: "titles/title",
	oidc: "oidc/sign-in",
	themes: "themes/tokyo-night",
	workbench: "workbench/try",
};

/** The things of other plugins that Guide sets up or opens. */
export const PROFILE = "pedroklein.places.profile" as KindName;
export const WORKSTREAM = "pedroklein.places.workstream" as KindName;
export const GATEWAY = "pedroklein.gateway.gateway" as KindName;
export const WEB = "pedroklein.web.web" as KindName;
export const GUARD = "pedroklein.guard.guard" as KindName;
export const MOCKUP = "pedroklein.mockups.mockup" as KindName;
export const SANDBOX = "pedroklein.sandboxes.sandbox" as KindName;

/** The page of the plugin's readme on the web. */
export const readmeOf = (id: PluginId): string => `https://pedroklein.github.io/pi-roam-plugins/${id}`;
