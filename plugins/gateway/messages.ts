// Every text a person reads.
import { formatTime } from "@earendil-works/pi-roam/v1";
import { gatewayPlugin } from "./plugin.ts";

const BACK = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" } as const;

export const messages = gatewayPlugin.messages({
	en: {
		gateway: "Model gateway",
		tickRun: "Run models",
		tickLook: "See aliases and providers",
		tickConfigure: "Configure",
		noSignIn: "A gateway has no sign-in of its own. Sign in to its providers instead.",
		notAProvider: "That provider isn't in this gateway.",
		unroutable: "This provider can't be behind a gateway: Roam lets only its own requests use it.",
		providers: "Providers, in the order they are tried",
		noProviders: "No providers yet. Add the ones this gateway may use.",
		addProvider: "Add a provider",
		allAdded: "Every model provider here is in the gateway already.",
		goneProvider: "A provider that isn't here now",
		pinnedLine: "Pinned: tried first",
		reserveLine: "Reserve: used only while pinned",
		restingLine: (until: number, reason: string) => `Resting until ${formatTime(until, BACK)}: ${reason}`,
		pin: "Pin",
		pinHint: "Try this provider before all others, for every session",
		reserve: "Reserve",
		reserveHint: "Use it only while it is pinned",
		resets: "Limit resets",
		afterHour: "An hour after it is hit",
		utcHour: "Every hour",
		utcDay: "Every day, midnight UTC",
		utcMonth: "Every month, midnight UTC",
		moveUp: "Move up",
		moveDown: "Move down",
		restNow: "Rest until its limit resets",
		wake: "Use it again now",
		removeProvider: "Remove from the gateway",
		aliases: "Aliases",
		aliasHint: "Sessions pick these names. Each runs on the first provider able to answer.",
		addAlias: "Add an alias",
		aliasPlaceholder: "medium-1",
		add: "Add",
		noModels: "No model yet",
		noModel: "None",
		removeAlias: "Remove this alias",
	},
});
