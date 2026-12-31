// What this plugin gives the agent tools of every kind: looks in words, drawings as pages, and a browser to see them.
import { documentOf, schemeOf } from "../share/dress.ts";
import type { Studio } from "../share/studio.ts";
import { brief } from "./brief.ts";
import { drawCharts } from "./chart-script.ts";
import { dressFor } from "./dress.ts";
import { AgentEyes } from "./eyes.ts";
import { KIT_FILES } from "./kit.ts";

export const studio: Studio = {
	brief: ({ look, name, tuned }, asked) =>
		look === null ? "This has no look: each piece brings its own styles." : brief(look, name, tuned, asked),
	draw: (html, style, isOther = false) => {
		const dress = dressFor(style, html, schemeOf(style, isOther), KIT_FILES);

		return { html: documentOf(html, dress, drawCharts.toString()), faults: dress.faults };
	},
	eyes: (env, name, context) => new AgentEyes(env, `artifacts-${name}`, context),
};
