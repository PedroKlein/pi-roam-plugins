// Templates: routines without what belongs to one person or place, as files, and the ones that come with the plugin.
import { type ComposeContext, checkValue, type RegistryTable, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Blank, type Draft, LEAST, type Step, Template, type Values } from "../contract.ts";
import { localZone } from "./blank-draft.ts";

const FORMAT = "pi-routine/1";

const BASE = {
	format: FORMAT,
	about: "",
	starts: [],
	prompt: "",
	rounds: 1,
	...LEAST,
	tells: { to: "inbox", when: "news" },
} satisfies Omit<Template, "name">;

const text = (key: string, label: string, value = ""): Blank => ({ key, label, value, choices: [], ask: false });

/** The templates everyone has. */
export const SHIPPED: readonly Template[] = [
	{
		...BASE,
		name: "Review my pull requests",
		about: "Says what to look at first in the pull requests that wait for your review.",
		starts: [{ kind: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], at: "08:30" }],
		check: {
			command: `gh pr list --repo "$repo" --search "review-requested:@me" --json number,title,updatedAt --jq '.[] | "#\\(.number) \\(.title), \\(.updatedAt)"'`,
			changed: true,
		},
		prompt:
			"Pull requests of {{repo}} wait for my review; what started this run lists them. Read each with `gh pr view` and " +
			"`gh pr diff`. Report {{strict}}. For each: what it does in one line, then what to look at, with the file and why. " +
			"Say which one to start with. Write nothing on GitHub.",
		level: "commands",
		bans: [
			"git push",
			"gh pr merge",
			"gh pr review",
			"gh pr comment",
			"gh pr close",
			"gh pr edit",
			"gh issue",
			"gh api",
		],
		needs: "It lists and reads the pull requests with gh.",
		blanks: [
			text("repo", "Repository, as owner/name"),
			{
				key: "strict",
				label: "What to report",
				value: "only what would break",
				choices: ["only what would break", "also missing tests", "also style"],
				ask: false,
			},
		],
	},
	{
		...BASE,
		name: "Look at new issues",
		about: "Says what each new issue of a GitHub repository is about, and where in the code to look.",
		starts: [{ kind: "github", repo: "{{repo}}", is: "issue" }],
		prompt:
			"A new issue came in; what started this run says which. Read it with `gh issue view --repo {{repo}}`. Say in one line whether it is " +
			"a fault, a wish or a question, and whether another open issue is about the same. For a fault, and when this " +
			"folder has the code of {{repo}}, look for the place in it and name the file and why. Say what is missing to go on. Write nothing on GitHub and change no files.",
		level: "commands",
		bans: ["git push", "git commit", "gh issue comment", "gh issue edit", "gh issue close", "gh pr", "gh api"],
		needs: "It reads issues with gh.",
		blanks: [text("repo", "Repository, as owner/name")],
	},
	{
		...BASE,
		name: "Build an issue",
		about: "Plans a labelled issue, waits for your yes, builds it on a branch of its own, tests and reviews it.",
		starts: [{ kind: "github", repo: "{{repo}}", is: "issue", label: "build" }],
		steps: [
			{
				kind: "agent",
				name: "Plan",
				prompt:
					"Take the issue of {{repo}} that `<what-started-this>` names below. Without such a part a person started this by " +
					"hand: take the one of `gh issue list --repo {{repo}} --label build --limit 1`. Read it with `gh issue view " +
					"--repo {{repo}}`, and the code it is about. Write a short plan: what changes, in which files, and how a test " +
					"shows that it works. Give the plan as your report. Change nothing.",
			},
			{ kind: "approval", name: "Is the plan right?", back: "Plan" },
			{
				kind: "agent",
				name: "Build",
				prompt: "Do what the plan says, with a test for it, and commit it here. Say what you changed.",
			},
			{ kind: "command", name: "Tests", command: 'eval "$test"', back: "Build" },
			{
				kind: "agent",
				name: "Review",
				prompt:
					"Compare the last commits here with the plan. Say what is wrong or missing; leave out matters of taste. Change nothing.",
				back: "Build",
			},
		],
		level: "commands",
		bans: ["git push", "gh pr", "gh issue comment", "gh issue edit", "gh issue close", "gh api"],
		minutes: 90,
		dollars: 5,
		apart: true,
		needs: "It reads issues with gh and works in a git worktree. What it makes stays on a branch there.",
		blanks: [text("repo", "Repository, as owner/name"), text("test", "Command that runs the tests", "npm test")],
	},
	{
		...BASE,
		name: "Weekly digest",
		about: "Tells people who don't follow every change what was finished this week.",
		starts: [{ kind: "weekly", days: ["fri"], at: "16:00" }],
		prompt:
			"Look at what was merged here in the last seven days, with `git log`. Write a digest for {{audience}}: the few " +
			"things that matter to them first, what is new for them, and what they have to do, if anything. At most 200 words. " +
			"When nothing was merged, there is nothing to do.",
		level: "commands",
		bans: ["git push", "git commit", "git checkout", "git reset"],
		needs: "It reads the history with git log.",
		blanks: [text("audience", "For whom", "people who don't read code")],
	},
	{
		...BASE,
		name: "New major versions",
		about: "Tells you when an npm dependency has a new major version, and what it breaks in your code.",
		starts: [{ kind: "weekly", days: ["mon"], at: "09:00" }],
		check: {
			command: `cd "$folder" && npm outdated --parseable --no-update-notifier --loglevel=error`,
			changed: true,
		},
		prompt:
			"Dependencies in {{folder}} have new versions; what started this run lists them. Look only at the ones with a new " +
			"major version. For each, read its changelog and find where our code uses what changed. Say what breaks and how much " +
			"work it is. Change nothing.",
		level: "commands",
		tools: ["pedroklein__web__web__*"],
		bans: ["git push", "npm install", "npm update", "npm publish"],
		needs: "It asks npm, and reads changelogs on the web.",
		blanks: [text("folder", "Folder with the package.json", ".")],
	},
	{
		...BASE,
		name: "Back up a folder",
		about: "Copies a folder somewhere else every night. No model, no cost.",
		starts: [{ kind: "weekly", days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], at: "02:00" }],
		command: `rsync -a "$folder" "$target" && echo "Copied $folder"`,
		tells: { to: "inbox", when: "failed" },
		needs: "It copies; it never deletes anything at the target.",
		blanks: [text("folder", "Folder to copy"), text("target", "Where to")],
	},
];

/** A model is there for one person and not for another. */
function withoutModel(step: Step): Step {
	if (step.kind !== "agent") {
		return step;
	}

	const { model: _model, ...rest } = step;

	return rest;
}

/** `draft` as a template, and whether a start had to stay behind because it names a routine here. */
export function templateOf(draft: Draft): { readonly template: Template; readonly tied: boolean } {
	const {
		place: _place,
		routine: _routine,
		zone: _zone,
		model: _model,
		at: _at,
		starts,
		steps,
		tells,
		blanks,
		...rest
	} = draft;

	const kept = starts.filter((start) => start.kind !== "routine");

	return {
		template: {
			format: FORMAT,
			about: "",
			...rest,
			...(steps === undefined ? {} : { steps: steps.map(withoutModel) }),
			starts: kept,
			// A choice says nothing about whoever chose; what they typed may.
			blanks: blanks.map((blank) => (blank.choices.length > 0 ? blank : { ...blank, value: "" })),
			tells: { to: tells.to.kind === "nobody" ? "nobody" : "inbox", when: tells.when },
		},
		tied: kept.length < starts.length || tells.to.kind === "session",
	};
}

/** The draft of a routine in `place` from `template`. */
export function draftFrom({ format: _format, about: _about, tells, ...rest }: Template, place: WorkspaceId): Draft {
	return {
		...rest,
		place,
		zone: localZone(),
		tells: { to: { kind: tells.to }, when: tells.when },
	};
}

/** What plugins bring, one a name: agents and the page know a template by it. */
export function composeTemplates(
	table: RegistryTable<readonly Template[]>,
	context: ComposeContext,
): readonly Template[] {
	const names = new Set(SHIPPED.map(({ name }) => name));
	const kept: Template[] = [];

	for (const { value, plugin } of table) {
		for (const template of value) {
			if (names.has(template.name)) {
				context.report({ message: `the template "${template.name}" is there twice`, plugins: [plugin] });
			} else {
				names.add(template.name);
				kept.push(template);
			}
		}
	}

	return kept;
}

/** `blanks` with `values` in them; a value for none of them is refused. */
export function withValues(blanks: readonly Blank[], values: Values): Blank[] {
	const given = new Map(values.map(({ key, value }) => [key, value]));
	const unknown = values.find(({ key }) => blanks.every((blank) => blank.key !== key));

	if (unknown !== undefined) {
		throw new Error(`It has no blank "${unknown.key}".`);
	}

	return blanks.map((blank) => ({ ...blank, value: given.get(blank.key) ?? blank.value }));
}

export const fileOf = (template: Template): string => `${JSON.stringify(template, null, "\t")}\n`;

/** The template in `file`, or an error that says why it is none. What it leaves out is as in a new routine. */
export function readTemplate(file: string): Template {
	const read: unknown = JSON.parse(file);

	if (typeof read !== "object" || read === null || (read as { format?: unknown }).format !== FORMAT) {
		throw new Error(`its "format" isn't "${FORMAT}"`);
	}

	const template: unknown = { ...BASE, ...read };
	const problem = checkValue(Template, template);

	if (problem !== undefined) {
		throw new Error(problem);
	}

	return template as Template;
}
