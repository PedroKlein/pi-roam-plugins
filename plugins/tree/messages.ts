// Every text a person reads.
import { formatNumber, formatTime } from "@earendil-works/pi-roam/v1";
import { treePlugin } from "./plugin.ts";

const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
const DAY: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" };

const some = (count: number, one: string, many: string): string =>
	count === 1 ? `1 ${one}` : `${formatNumber(count)} ${many}`;

export const messages = treePlugin.messages({
	en: {
		tree: "Tree",
		openTree: "Open the conversation tree",
		search: "Search every branch",
		counts: (count: number, branches: number) =>
			`${some(count, "message", "messages")}, ${some(branches, "branch", "branches")}`,
		foldOthers: "Fold others",
		showOthers: "Show others",
		empty: "Your messages show here once you send one.",
		nothingFound: "No message says that.",
		youAreHere: "You are here",
		stillWorking: "Still working",
		folded: (count: number) => `+${formatNumber(count)}`,
		foldedLabel: (count: number) => `${some(count, "other branch starts", "other branches start")} here`,
		noWords: "A message without words",
		newBranch: "New branch",
		clock: (at: number) => formatTime(at, CLOCK),
		day: (at: number) => formatTime(at, DAY),
		messageMenu: (said: string) => `Go back to: ${said}`,
		switchTo: "Switch to this branch",
		switchToHint: "The chat goes on where this branch ended.",
		edit: "Edit and send again",
		editHint: "Puts it in your message box, on a new branch.",
		after: "Continue after its answer",
		afterHint: "Your next message starts a branch there.",
		openSession: "Open as a new session",
		openSessionHint: "Copies the chat up to here. Can use its own worktree.",
		name: "Name this branch",
		branchName: "Name",
		save: "Save",
		cancel: "Cancel",
		branchHere: "Branch from here",
		place: (at: number, count: number) => `${formatNumber(at)} of ${formatNumber(count)}`,
		branchesHere: (count: number) => some(count, "branch", "branches"),
		previousBranch: "Previous branch",
		nextBranch: "Next branch",
		newAfter: (message: string) => `New branch after ${message}. Your files stay as they are now.`,
		newFromStart: "New branch from the start. Your files stay as they are now.",
		stay: "Back to where I was",
		bringSummary: "Bring a summary of what I leave",
		summaryHint: "Pi writes what was tried and decided there and adds it here.",
		writingSummary: "Writing the summary",
		summaryOf: "From the branch you left",
		copies: "Copies",
		upTo: (count: number, at: string) => `${some(count, "message", "messages")}, up to ${at}`,
		project: "Project",
		ownWorktree: "Give it its own worktree",
		ownWorktreeHint: "Both can work at once without touching each other’s files. Starts from the last commit.",
		create: "Open session",
		cantMake: "You can't start sessions in this project. Ask someone who runs it for the Editor role there.",
		notCopied: "You can't write in the new session, so the chat wasn't copied.",
		moved: (folder: string) => `Copied from another session. This one works in ${folder}.`,
	},
});
