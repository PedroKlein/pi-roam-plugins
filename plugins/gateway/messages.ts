// Every text a person reads.
import { formatTime } from "@earendil-works/pi-roam/v1";
import { gatewayPlugin } from "./plugin.ts";

const TIME = { hour: "numeric", minute: "2-digit" } as const;
const DAY_AND_TIME = { month: "short", day: "numeric", ...TIME } as const;

const back = (until: number): string =>
	formatTime(until, new Date(until).toDateString() === new Date().toDateString() ? TIME : DAY_AND_TIME);

export const messages = gatewayPlugin.messages({
	en: {
		gateway: "Model gateway",
		tickRun: "Run models",
		tickLook: "See aliases and providers",
		tickConfigure: "Configure",
		noSignIn: "A gateway has no sign-in of its own. Sign in to its providers instead.",
		notAProvider: "That provider isn't in this gateway.",
		unroutable: "This provider can't be behind a gateway: Roam lets only its own requests use it.",
		noProviders: "No providers yet. Add the ones this gateway may use.",
		addProvider: "Add a provider",
		allAdded: "Every model provider here is in the gateway already.",
		goneProvider: "A provider that isn't here now",
		board: "Board",
		openBoard: "Open the board",
		alias: "Alias",
		everyoneAwake: (first: string) => `Every provider is available. ${first} goes first.`,
		someResting: (names: string, first: string) => `Resting now: ${names}. ${first} goes first.`,
		goesFirst: "Goes first",
		pinnedFirst: "Pinned, goes first",
		onlyPinned: "Only while pinned",
		ready: "Ready",
		restingUntil: (until: number) => `Resting until ${back(until)}`,
		becauseLimit: "Hit its limit",
		becauseTransient: "Failed to answer",
		becauseHand: "Rested by hand",
		answering: "Answering",
		next: "Next",
		resting: "Resting",
		chooseModel: "Choose a model",
		notChosen: "No model",
		modelAt: (alias: string, provider: string) => `${alias} on ${provider}`,
		searchModels: "Search models",
		noMatch: "No model matches.",
		chosen: "Chosen",
		leaveOut: "Don't use this provider for this alias",
		pinName: (name: string) => `Pin ${name}`,
		moveName: (name: string) => `Move ${name}. Drag it, or use the arrow keys.`,
		restIt: "Rest it",
		pin: "Pin",
		pinHint: "Try this provider before all others, for every session",
		reserve: "Reserve",
		reserveHint: "Use it only while it is pinned",
		resets: "Limit resets",
		afterHour: "An hour after it is hit",
		utcHour: "Every hour",
		utcDay: "Every day, midnight UTC",
		utcMonth: "Every month, midnight UTC",
		moveUp: "Try it earlier",
		moveDown: "Try it later",
		wake: "Use it again now",
		removeProvider: "Remove from the gateway",
		aliasHint: "Sessions pick these names. Each runs on the first provider able to answer.",
		addAlias: "Add an alias",
		aliasPlaceholder: "medium-1",
		add: "Add",
		removeAlias: "Remove this alias",
	},
});
