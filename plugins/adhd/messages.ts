// Every text a person reads.
import { formatTime } from "@earendil-works/pi-roam/v1";
import { adhdPlugin } from "./plugin.ts";

const CLOCK: Intl.DateTimeFormatOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };

export const messages = adhdPlugin.messages({
	en: {
		sideChat: "Side chat",
		sideChats: (count: number) => `${String(count)} side chats`,
		openSideChat: "Open side chat",
		newSideChat: "New side chat",
		askOnTheSide: "Ask on the side",
		ask: "Ask on the side…",
		empty: "Ask without interrupting",
		doing: "What are you doing right now?",
		approach: "Why this approach?",
		check: "What should I check before you finish?",
		startWith: "Start with",
		thisChat: "This chat",
		nothing: "Nothing",
		startHint: "This chat: it knows what was said so far. Nothing: a blank question, cheaper.",
		onlyReads: "Only reads",
		onlyReadsHint: "It reads files. It changes nothing and runs no commands, and the main chat never sees it.",
		knows: (at: number) => `Knows the chat up to ${formatTime(at, CLOCK)}`,
		useInChat: "Use in chat",
		fromSideChat: "From a side chat:",
		wholeSideChat: "The whole side chat",
		summaryInChat: "Summary in chat",
		startSession: "Start a session",
		startSessionHint: "A new session in the same place gets this brief as its first message.",
		writingBrief: "Writing the brief…",
		brief: "Brief",
		start: "Start",
		cancel: "Cancel",
		sessionName: "New session",
		cantStart: "You can't make a session here.",
		asked: "Asked",
		answered: "Answered",
		startedBlank: "Started with nothing",
		more: (question: string) => `More for ${question}`,
		remove: "Remove",
		gone: "This side chat was removed.",
	},
});
