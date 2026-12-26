// Every text a person reads.
import { browserPlugin } from "./plugin.ts";

export const messages = browserPlugin.messages({
	en: {
		tools: "Browser",
		toolsNote: "Agents can browse with a headless browser of their own, one per session.",
		toolsHidden: "Disabled here: agents here and below get no Browser tools.",
		toolOpen: "Open a page",
		toolSnapshot: "Snapshot the page",
		toolClick: "Click",
		toolFill: "Fill a field",
		toolPress: "Press a key",
		toolWait: "Wait for the page",
		toolRead: "Read the page's text",
		toolScreenshot: "Take a screenshot",
		toolTab: "Open, switch and close tabs",
		toolClose: "Close the browser",
		pane: "Browser",
		loading: "Loading…",
		connecting: "Connecting to the browser…",
		noPage: "No page yet. The agent's browser shows here once it opens one.",
		keys: "Keys to the page",
		take: "Take control",
		handBack: "Hand back",
		youDrive: "You have control: the agent waits until you hand it back.",
		otherDrives: (name: string) => `${name} has control: the agent waits.`,
		agentDrives: "The agent's browser, live.",
	},
});
