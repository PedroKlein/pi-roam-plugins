export interface Plugin {
	/** Its folder in `plugins/`, and its page. */
	readonly id: string;
	readonly name: string;
	/** What changes for the person, in one short sentence. */
	readonly promise: string;
	/** The annoyance without it, in a user's words. */
	readonly problem: string;
	/** Plugins it works with today, and how. */
	readonly friends?: Readonly<Record<string, string>>;
	/** More pages than its readme. */
	readonly pages?: readonly { readonly text: string; readonly link: string }[];
}

export interface Group {
	readonly name: string;
	/** The ground its pages open on. */
	readonly ground: string;
	readonly plugins: readonly Plugin[];
}

export const GROUPS: readonly Group[] = [
	{
		name: "Start here",
		ground: "#f8cf7c",
		plugins: [
			{
				id: "guide",
				name: "Guide",
				promise: "Try seven plugins in a practice session that costs nothing.",
				problem: "I cloned twenty-eight folders and don't know which ones I want.",
				friends: {
					ask: "The first stop of its tour.",
					guard: "Deny a risky command in the practice session.",
					places: "An agent sets up your workstreams with you.",
				},
			},
		],
	},
	{
		name: "Decide and steer",
		ground: "#bfe0ea",
		plugins: [
			{
				id: "ask",
				name: "Ask",
				promise: "Agents ask with a form and keep working until you answer.",
				problem:
					"It asked me 'Postgres or Redis?' in the middle of a long message, and nothing moved until I came back.",
				friends: {
					mockups: "For a picture with more detail than a sketch.",
					away: "A notification answers a short question.",
					pets: "Your pet brings the question to where you type.",
				},
			},
			{
				id: "plan",
				name: "Plan",
				promise: "See where the work stands, and do your part of it.",
				problem: "After an hour I can't tell what it has done, or that it needs an API key from me.",
				friends: {
					findings: "Two of its templates list what a review found there.",
					places: "The sessions of a workstream share one plan.",
				},
			},
			{
				id: "mockups",
				name: "Mockups",
				promise: "Point at a drawn screen, and it changes before anything is built.",
				problem: "I only see what the agent understood once it has built it.",
				friends: {
					artifacts: "Needed: comments and design systems.",
					browser: "Shows the built page that is checked against the mockup.",
				},
			},
			{
				id: "presentations",
				name: "Presentations",
				promise: "Your notes stay with you, and everyone follows your slide.",
				problem: "When I share my screen, everyone sees my notes, and nobody can look back at a slide.",
				friends: {
					artifacts: "Needed: comments and design systems.",
					mockups: "The same design system for screens and slides.",
				},
			},
			{
				id: "explainers",
				name: "Explainers",
				promise: "Ask about any part, and the answer opens right there.",
				problem:
					"I ask how something works, get four screens of text, and can't tell what is checked and what is guessed.",
				friends: { artifacts: "Needed: comments and design systems.", presentations: "The same design systems." },
			},
			{
				id: "artifacts",
				name: "Artifacts",
				promise: "Comment on all you see, then send it in one go.",
				problem: "I notice five things at once, and the agent starts on the first before I've said the second.",
				friends: {
					mockups: "Screens before they are built.",
					presentations: "Slides, with your notes beside them.",
					explainers: "Pages that show how something works.",
				},
			},
			{
				id: "findings",
				name: "Findings",
				promise: "Choose what gets fixed, and see how many lines it adds.",
				problem: "I ask for a review, and the agent fixes every edge case it finds, whoever would hit it.",
				friends: { plan: "Its template for big changes reports here." },
			},
			{
				id: "tree",
				name: "Tree",
				promise: "Go back, ask differently, and keep both ways.",
				problem: "One answer went the wrong way, and everything after it builds on that.",
				friends: { adhd: "Its buttons and the tree’s share one row under an answer." },
			},
			{
				id: "annotate",
				name: "Annotate",
				promise: "Mark the words you mean, and send all notes at once.",
				problem:
					'The third point, no, the one after that": I describe which sentence I mean instead of what I want.',
			},
			{
				id: "adhd",
				name: "ADHD",
				promise: "Write a stray thought down without leaving the session.",
				problem:
					"While the agent runs the tests I remember something, and when it is done I have forgotten it again.",
				friends: { away: "During a focus, only its sessions alert you.", pets: "Pets stay away during a focus." },
			},
		],
	},
	{
		name: "Let agents work, safely",
		ground: "#f3b795",
		plugins: [
			{
				id: "guard",
				name: "Guard",
				promise: "Risky commands wait until you allow or deny them.",
				problem:
					"I asked for a cleanup, and the agent deleted the fixtures my tests need before I saw the command.",
				friends: {
					away: "A notification when a command waits for you.",
					routines: "Guard asks in a routine’s runs too.",
				},
			},
			{
				id: "sandboxes",
				name: "Sandboxes",
				promise: "The agent works on a copy, and you get a branch.",
				problem: "I want to let an agent install, delete and try things, but not in the folder I am working in.",
				friends: {
					routines: "Each run can have a container of its own.",
					places: "Choose the machine under a workstream’s message box.",
				},
			},
			{
				id: "send-work",
				name: "Send work",
				promise: "Write it down, and it starts in the right place.",
				problem:
					"I notice a bug in the middle of something else, and first have to find the right project to tell an agent.",
				friends: { places: "Says what each place is for, so work lands in the right one." },
			},
			{
				id: "pull-requests",
				name: "Pull requests",
				promise: "A check fails, and the session that opened the pull request fixes it.",
				problem: "I have eight open pull requests and no idea which session to go back to when one fails.",
				friends: {
					findings: "Reviews someone else’s change, which this list leaves out.",
					coordinator: "What its threads open shows here too.",
				},
			},
			{
				id: "coordinator",
				name: "Coordinator",
				promise: "One chat hands out the work and hears how each part went.",
				problem: "One change touches three repos, so I carry results from session to session by hand.",
				friends: {
					places: "One coordinator for each workstream.",
					ask: "A thread’s question is answered in the list of threads.",
				},
			},
			{
				id: "routines",
				name: "Routines",
				promise: "The check runs each weekday morning and writes when something matters.",
				problem: "I only notice a new major version when something already broke, because nobody checks.",
				friends: {
					guard: "Still asks before a risky command in a run.",
					sandboxes: "Gives each run a container of its own.",
				},
				pages: [
					{ text: "What starts a routine", link: "/routines/starts" },
					{ text: "Several steps", link: "/routines/steps" },
					{ text: "Where runs work", link: "/routines/where-runs-work" },
					{ text: "Routines in code", link: "/routines/in-code" },
				],
			},
			{
				id: "web",
				name: "Web",
				promise: "Press a number in an answer and read the passage behind it.",
				problem: "It says 200 orders per request, but I have to search the page myself to check.",
				friends: { browser: "Opens a source in the browser beside the chat." },
			},
			{
				id: "browser",
				name: "Browser",
				promise: "Watch the agent browse, and take over when it needs you.",
				problem: "The export stops at the sign-in, because the code is on my phone.",
				friends: { web: "Hands over pages that need a person." },
			},
			{
				id: "away",
				name: "Away",
				promise: "Answer your agent from a notification, without opening Pi.",
				problem: "I come back from a coffee and the agent has waited twenty minutes for one short answer.",
				friends: {
					ask: "Answer a short question from the notification.",
					adhd: "During a focus, only its sessions alert you.",
				},
			},
			{
				id: "pets",
				name: "Pets",
				promise: "Agents' questions come to where you are typing.",
				problem: "An agent in another session asked me something an hour ago, and I never looked.",
				friends: {
					ask: "Short questions get their answer buttons on the pet’s note.",
					adhd: "Pets stay away during a focus.",
				},
				pages: [{ text: "Pet files", link: "/pets/pet-file" }],
			},
		],
	},
	{
		name: "Set up Pi your way",
		ground: "#cfe3c8",
		plugins: [
			{
				id: "places",
				name: "Places",
				promise: "Name the repo, and the session starts there, knowing what was decided.",
				problem: "Our checkout is four repos, so I pick the wrong folder and explain last week's decisions again.",
				friends: {
					coordinator: "One chat that hands out the work of a workstream.",
					"send-work": "Finds the right place for what you write.",
					sandboxes: "Choose where a session runs.",
				},
				pages: [{ text: "place.json", link: "/places/place-json" }],
			},
			{
				id: "repos",
				name: "Repos",
				promise: "The agent reads the library's real code, and the next session knows.",
				problem:
					"My agent answers from memory about a library, and the next session looks the same thing up again.",
				friends: {
					places: "Share both lists in one folder.",
					sandboxes: "A session there gets its own copy of what it reads.",
				},
			},
			{
				id: "terminal",
				name: "Terminal",
				promise: "One key opens lazygit where the agent works.",
				problem:
					"To see what the agent changed I open a terminal, find the right worktree and start lazygit, every time.",
				friends: {
					places: "Opens in any repo of a workstream.",
					guard: "Checks the commands agents type into terminals.",
					themes: "Recolours the terminals too.",
				},
			},
			{
				id: "gateway",
				name: "Gateway",
				promise: "When one provider hits its limit, the next one answers.",
				problem: "My subscription hits its limit at three, and the session stops in the middle of a fix.",
				friends: { guide: "An agent sets it up with you." },
			},
			{
				id: "titles",
				name: "Titles",
				promise: "Every session gets a short title you can find again.",
				problem: 'My sessions are all called "hey, can you look at…", so I open three to find the right one.',
				friends: { "send-work": "The sessions it starts get titles too." },
			},
			{
				id: "oidc",
				name: "OIDC sign-in",
				promise: "People sign in with their own account; groups decide their role.",
				problem: "Our team shares a Pi, and I send every invite link by hand and forget who left.",
				friends: { sandboxes: "Gives members a machine once they are kept off the server." },
			},
			{
				id: "themes",
				name: "Themes",
				promise: "Switch your terminal's theme, and Pi changes with it.",
				problem: "I switch my whole machine to another theme, and Pi is the one window that stays as it was.",
				friends: { terminal: "Its terminals change colour with Pi." },
			},
			{
				id: "workbench",
				name: "Workbench",
				promise: "See the plugin work in a test Pi before yours gets it.",
				problem: "Pi says the plugin is done, and I find the broken button after I applied it.",
			},
		],
	},
];

export const PLUGINS: readonly Plugin[] = GROUPS.flatMap(({ plugins }) => plugins);
