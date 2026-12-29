// The templates that come with Plan. Their steps become a plan's as they are written here, so a person reads the titles
// and the agents read the rest.
import type { Template } from "../contract.ts";

const FINDINGS =
	"If you have the tool `pedroklein__findings__review__report`, a person chooses from what you give it, and sees nothing " +
	"else: call it before you answer, with all that was found, what you would leave too, or with an empty list. Each " +
	"finding needs `id`, `title`, `breaks` and `fixes` (`[{ title, lines }]`, at least one, also for one to leave), and " +
	"may have `who`, `file`, `line`, `proof` and `leave`, the reason to leave it; all are plain text but `line`. When the call fails, correct it and call again.";

export const SHIPPED: readonly { readonly id: string; readonly template: Template }[] = [
	{
		id: "review-big-change",
		template: {
			title: "Review a big change",
			about: "Three reviewers, your choice, fixes, one second look",
			steps: [
				{
					id: "read",
					title: "Read the change and who uses it",
					detail:
						"Read the whole change and the code that calls it. Don't look for faults yet. Answer how many files and " +
						"parts it touches, what it does, who uses that code and how, and where a fault would hurt somebody. If " +
						"you have the tool `pedroklein__findings__review__start`, start the review with it, and pass on what it " +
						"answers about this repo.",
					agents: {},
				},
				{
					id: "look",
					title: "Look from three sides",
					detail:
						"Say who really hits each thing you find; that an input is possible isn't enough. What nobody hits, or " +
						"costs more to fix than it harms, is one to leave: name it as that, with the reason. Say how many lines a " +
						"fix adds, in the smallest form that works. It is fine to find nothing. Change no code. Answer your " +
						"findings in text only, also when you have a tool to report them: the next step joins them and reports.",
					after: ["read"],
					agents: {
						parts: [
							{ name: "Does it work", task: "Does the change do what it is for, in the ways people use it?" },
							{
								name: "Is it safe",
								task: "Can it lose or leak data, let somebody do what they may not, or break what worked before?",
							},
							{
								name: "Can it be less",
								task: "Which code of the change could go, or be what the repo or its libraries already have?",
							},
						],
					},
				},
				{
					id: "happen",
					title: "See each finding happen",
					detail:
						"Try to see each finding happen: write a test that fails, or give steps that show it. Leave no test or " +
						"other change behind. First join findings that are the same. What you can't show is one to leave. So is code " +
						`that could go but harms nobody. ${FINDINGS} Report each joined finding once.`,
					after: ["look"],
					agents: {},
				},
				{
					id: "choose",
					title: "Choose what to fix",
					detail: "The findings are in the chat. Say which ones to fix. The plan waits here for you.",
					after: ["happen"],
					yours: true,
				},
				{
					id: "fix",
					title: "Fix what you chose",
					detail:
						"Fix only what the person chose, each in the smallest way they agreed to. Say how many lines each fix " +
						"took. When one grows far past what was said, stop and ask. Leave what else you notice alone, and name it.",
					after: ["choose"],
				},
				{
					id: "second",
					title: "Second look, once",
					detail:
						"Look at the fixes only, for what they broke. Tell the person what is new, and don't fix it. " +
						`${FINDINGS} Give this call \`again: true\`. Then mark this step done and stop, whatever you found.`,
					after: ["fix"],
				},
			],
		},
	},
	{
		id: "simplify-folder",
		template: {
			title: "Simplify a folder",
			about: "Find code that can go, your choice, remove it",
			steps: [
				{
					id: "find",
					title: "Find code that can go",
					detail:
						"Look for code nobody needs: options nobody sets, a second way to do the same, a cache or a retry without " +
						"a reason, layers with one user, what the platform already has. Say how many lines go with each. Change " +
						'no code. If you have the tools `pedroklein__findings__review__…`, start a review with `mode: "cut"` and ' +
						"report there.",
					agents: {},
				},
				{
					id: "check",
					title: "Check that nobody uses it",
					detail:
						"For each thing that can go, search for who uses it, also outside the folder, by name in strings and in " +
						`published interfaces. Say which must stay, and why. ${FINDINGS} Report what must stay again, with \`leave\`.`,
					after: ["find"],
					agents: {},
				},
				{
					id: "choose",
					title: "Choose what goes",
					detail: "What can go is in the chat. Say what to remove. The plan waits here for you.",
					after: ["check"],
					yours: true,
				},
				{
					id: "remove",
					title: "Remove what you chose",
					detail:
						"Remove only what the person chose. Leave the tests that still make sense as they are, and run them.",
					doneWhen: "The tests pass, and the lines that went are counted",
					after: ["choose"],
				},
			],
		},
	},
	{
		id: "same-change-many-files",
		template: {
			title: "Same change in many files",
			about: "One agent for each file, then you look it over",
			steps: [
				{
					id: "find",
					title: "Find the files",
					detail: "Find every file that needs the change. Change nothing. Answer their paths as `parts`.",
					agents: {},
				},
				{
					id: "change",
					title: "Change each file",
					detail:
						"Make the change in your file only. Other agents work on the other files at the same time, so commit " +
						"nothing and leave their files alone. When the change doesn't fit your file, say so and leave it.",
					after: ["find"],
					agents: { from: "find" },
				},
				{
					id: "look",
					title: "Look it over",
					detail: "What changed is in the chat. Say what should be different, or mark this done.",
					after: ["change"],
					yours: true,
				},
			],
		},
	},
];
