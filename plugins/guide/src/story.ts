// What the demo's agent says and does, answer by answer. It has no model behind it: it goes by what already happened in
// the conversation, so a message of the person's own or a plugin that is off doesn't put it out of step.
import { agentTool, type JsonObject } from "@earendil-works/pi-roam/v1";
import { type Chapter, Run, type Step } from "../contract.ts";
import { MOCKUP } from "./catalog.ts";

/** A message of the conversation, as far as the story reads it. */
export interface Heard {
	readonly role: string;
	readonly text: string;
	/** An assistant's message that calls a tool. */
	readonly calls: boolean;
	/** A tool's result that is an error. */
	readonly failed: boolean;
}

/** The next answer: words, or one tool call. */
export type Said = string | { readonly tool: string; readonly args: JsonObject };

const toolOf = (kind: string, verb: string): string => agentTool(kind, verb);
const PLAN = "pedroklein.plan.plan";

const call = (tool: string, args: JsonObject): string => `await tools.${tool}(${JSON.stringify(args)});`;
const step = (to: Step): string => call(toolOf(Run.name, "step"), { step: to });

const mark = (id: string, status: string, more: JsonObject = {}): string =>
	call(toolOf(PLAN, "step"), { step: id, status, ...more });

const QUESTION: JsonObject = {
	label: "Store",
	prompt: "Where should login sessions live?",
	type: "single",
	context: "Sign-in needs a place to keep who is logged in.",
	options: [
		{
			label: "Postgres",
			description: "One more table in the database you already run.",
			recommended: true,
			picture: { diagram: "flowchart TD\n  B[Browser] --> S[Shop]\n  S -->|orders, sessions| P[(Postgres)]" },
		},
		{
			label: "Redis",
			description: "Fastest, and one more service to run.",
			picture: {
				diagram:
					"flowchart TD\n  B[Browser] --> S[Shop]\n  S -->|orders| P[(Postgres)]\n  S -->|sessions| R[(Redis)]",
			},
		},
	],
};

const STEPS: JsonObject[] = [
	{ id: "store", title: "Choose where sessions live" },
	{ id: "page", title: "Build the page", after: ["store"] },
];

const CLEAR_OUT: JsonObject = { id: "old", title: "Clear out the old login", after: ["page"] };

const signIn = (heading: string, lead: string, fields: string, action: string): string =>
	`<main style="display:grid;place-items:center;min-height:100vh;padding:24px;box-sizing:border-box;background:var(--sunken)"><section class="card" style="display:grid;gap:18px;width:100%;max-width:340px;padding:28px"><div class="stack"><h1 style="font-size:var(--text-xl)">${heading}</h1><p class="muted">${lead}</p></div>${fields}<button class="btn main wide" data-name="Main button">${action}</button></section></main>`;

const EMAIL = '<label class="field stack" data-name="Email">Email<input value="ines@example.com"></label>';

const PASSWORD =
	'<label class="field stack" data-name="Password">Password<input type="password" value="practice"></label>';

const PAGES: JsonObject[] = [
	{
		screen: "password",
		option: "A",
		title: "With a password",
		html: signIn("Sign in", "To see your orders and addresses.", EMAIL + PASSWORD, "Sign in"),
	},
	{
		screen: "link",
		option: "B",
		title: "With a link by email",
		html: signIn("Sign in", "We email you a link. There is no password to remember.", EMAIL, "Send me a link"),
	},
];

const mockup = (verb: string, args: JsonObject = {}): string => call(toolOf(MOCKUP, verb), args);

const DRAWING: readonly string[] = [
	mockup("style", { style: "work" }),
	mockup("look"),
	...PAGES.map((page) => mockup("screen", { ...page, section: "Sign-in page", width: 420, height: 480 })),
	mockup("show"),
];

type Beat =
	| { readonly kind: "act"; readonly said: Said }
	/** Says something and stops until the form is answered. */
	| { readonly kind: "wait"; readonly said: string };

const script = (...lines: readonly string[]): Beat => ({
	kind: "act",
	said: { tool: "codemode", args: { code: lines.join("\n") } },
});

function beats(chapters: readonly Chapter[], denied: boolean): readonly Beat[] {
	const plans = chapters.includes("plan");
	const asks = chapters.includes("ask");
	const guards = chapters.includes("guard");
	const draws = chapters.includes("mockups");

	return [
		...(plans || asks
			? [
					script(
						...(asks ? [step("ask")] : []),
						...(plans
							? [
									call(toolOf(PLAN, "make"), {
										title: "Add a sign-in page",
										steps: guards ? [...STEPS, CLEAR_OUT] : STEPS,
									}),
								]
							: []),
						...(asks
							? [call("pedroklein__ask__tools__ask", { questions: [QUESTION], meanwhile: "I write the tests" })]
							: []),
					),
				]
			: []),
		...(asks ? [{ kind: "wait", said: "I asked you one thing. Meanwhile I'm writing the tests." } as const] : []),
		...(plans || guards || draws
			? [
					script(
						...(guards ? [step("guard")] : []),
						...(plans
							? [mark("store", "done"), mark("page", "done"), ...(guards ? [mark("old", "doing")] : [])]
							: []),
						...(draws ? DRAWING : []),
					),
				]
			: []),
		...(guards ? [{ kind: "act", said: { tool: "bash", args: { command: "rm -rf old-login" } } } as const] : []),
		script(
			step("end"),
			...(plans && guards
				? [denied ? mark("old", "skipped", { note: "You said no to the delete." }) : mark("old", "done")]
				: []),
		),
	];
}

/** Ask's message once its form is settled: answered, left to the agent, or out of time. */
const SETTLED = /^(?:Answers to your questions|.* left this to you: |Nobody answered in time: )/u;

/** What Ask's Explain and other plugins' small requests get, which come without the conversation's own messages. */
export function aside(asked: string): string {
	if (asked.includes("The option: Redis")) {
		return "Redis keeps the sessions in memory, so each page opens a little faster. But it is a second service to run, and when it restarts, everyone may have to sign in again.\n\nThis explanation is part of the practice session. With a real model, you can ask on.";
	}

	return asked.includes("The question: ")
		? "Each visitor who signs in gets a session, and the shop has to look it up on every page. Postgres keeps it beside your other data. Redis answers faster, but is one more thing to run.\n\nThis explanation is part of the practice session. With a real model, you can ask on."
		: "Practice";
}

/** What a side chat gets. */
export const BESIDE =
	"This stays between us: the agent in the main chat doesn't see it. I'm scripted, so I can't say more here. With a real model, I read your files and know what the agent is doing.";

/** The next answer in a conversation that went as `heard`. */
export function nextOf(heard: readonly Heard[], chapters: readonly Chapter[]): Said {
	const denied = heard.some(({ role, failed }) => role === "toolResult" && failed);
	const all = beats(chapters, denied);
	const settled = heard.some(({ role, text }) => role === "user" && SETTLED.test(text));
	const made = heard.filter(({ calls }) => calls).length;
	const acts = all.filter(({ kind }) => kind === "act");
	const waitAt = all.findIndex(({ kind }) => kind === "wait");

	if (waitAt !== -1 && made === waitAt && !settled) {
		const already = heard.some(({ role, calls }) => role === "assistant" && !calls);

		return already
			? "I'm a scripted agent, so I can't answer that. Pick an answer in the form above and I go on."
			: (all[waitAt]?.said ?? "");
	}

	const next = acts[made];

	if (next !== undefined) {
		return next.said;
	}

	if (heard.at(-1)?.role === "user") {
		return "Got it. I'm a scripted agent, so nothing changes here. In a session of your own, a real one does it.";
	}

	return `The sign-in page is in.${chapters.includes("guard") ? ` ${denied ? "The old login stays, because you said no." : "The old login is gone."}` : ""}

- A session lasts 30 days, then people sign in again.
- Old sessions are cleared once a night.
- Wrong passwords wait a second longer each time.`;
}
