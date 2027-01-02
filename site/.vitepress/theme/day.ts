export interface Hour {
	readonly time: string;
	readonly plugin: string;
	readonly title: string;
	readonly text: string;
	readonly sky: string;
}

/** The day on the homepage, from morning to night. */
export const DAY: readonly Hour[] = [
	{
		time: "08:30",
		plugin: "routines",
		title: "It checked before you were up",
		text: "Say what should happen and when. A routine runs by itself and writes to you only when something matters.",
		sky: "#f8cf7c",
	},
	{
		time: "08:50",
		plugin: "places",
		title: "Nobody has to explain last week again",
		text: "A workstream holds the repos and the decisions of one piece of work. Name the repo, and the session starts there, knowing them.",
		sky: "#f3d998",
	},
	{
		time: "09:15",
		plugin: "plan",
		title: "See where the work stands",
		text: "The agent keeps a plan while it works. The step only you can do waits in your Inbox.",
		sky: "#e2e0b4",
	},
	{
		time: "09:40",
		plugin: "send-work",
		title: "You notice a bug. Hand it over in one line",
		text: "A shortcut opens one box over any app on your Mac. Write or say what should get done, and it starts in the right project.",
		sky: "#cfe3c8",
	},
	{
		time: "10:20",
		plugin: "ask",
		title: "A question doesn’t stop the work",
		text: "Agents ask with a form and keep working until you answer. Have any option explained first, in private.",
		sky: "#c4e2dc",
	},
	{
		time: "11:10",
		plugin: "mockups",
		title: "Point at it before it is built",
		text: "The agent draws the screen first. Press any part of it and say what should change.",
		sky: "#bfe0ea",
	},
	{
		time: "11:45",
		plugin: "web",
		title: "Check where that number comes from",
		text: "Each number in an answer opens the passage behind it, next to the chat.",
		sky: "#b3dae6",
	},
	{
		time: "12:30",
		plugin: "away",
		title: "Go to lunch",
		text: "When an agent needs you, a notification comes. Answer from there. Your Mac stays awake while agents work.",
		sky: "#a9d3e0",
	},
	{
		time: "14:00",
		plugin: "adhd",
		title: "A stray thought, out of your head",
		text: "Write it down without leaving the session. It waits on your Desk, or for the day you named.",
		sky: "#c9d3d2",
	},
	{
		time: "14:40",
		plugin: "gateway",
		title: "One subscription hits its limit. The fix goes on",
		text: "Give a model a name of your own. When one provider can’t answer, the next one does.",
		sky: "#ecd2b0",
	},
	{
		time: "15:10",
		plugin: "guard",
		title: "It was about to delete the wrong folder",
		text: "Risky commands wait until you allow or deny them: force pushes, recursive deletes, secret files.",
		sky: "#f3b795",
	},
	{
		time: "16:00",
		plugin: "findings",
		title: "Not every edge case is worth a fix",
		text: "A review says who hits each problem and how much code its fix adds. You choose, and what you leave is remembered.",
		sky: "#f0a98d",
	},
	{
		time: "16:45",
		plugin: "coordinator",
		title: "Three repos, one chat",
		text: "One long chat hands the work to sessions of their own and hears how each part went.",
		sky: "#ea9a8a",
	},
	{
		time: "17:30",
		plugin: "sandboxes",
		title: "Let it try things overnight, on a copy",
		text: "The session works in a container of its own. You get a branch, and your folder stays as it is.",
		sky: "#d98a92",
	},
];
