// Every text a person reads on the page. The alerts' own words are the server's, which has no reader's language.
import { awayPlugin } from "./plugin.ts";

export const messages = awayPlugin.messages({
	en: {
		button: "Alerts and keep awake",
		buttonAwake: "Alerts and keep awake. This Mac is staying awake.",
		staysAwake: "Mac stays awake",
		maySleep: "Mac may sleep",
		lowBattery: "Low battery: Mac may sleep",
		awakeUnavailable: "Can't keep this machine awake",
		working: (count: number) => {
			if (count === 0) {
				return "No agents working";
			}

			return count === 1 ? "1 agent working" : `${String(count)} agents working`;
		},
		whileWorking: "While working",
		oneHour: "1 hour",
		untilStopped: "Until I stop it",
		awakeHint: "The screen still turns off. Closing the lid still sleeps.",
		sessionAlerts: "Alerts for this session",
		on: "On",
		off: "Off",
		pause: "Pause all alerts",
		pauseOff: "Off",
		untilTomorrow: "Until tomorrow",
		settings: "Alert settings",
		denied: "macOS blocks these alerts. Allow Pi Alerts in System Settings, Notifications.",
		alertsUnavailable: "Alerts need a Mac with Apple's Command Line Tools (xcode-select --install).",
		alertsGroup: "Alerts",
		asks: "When an agent asks",
		asksHint: "Any open request in your Inbox, with a sound",
		runs: "When a run finishes or fails",
		runsHint: "Skipped when you have already read the answer",
		runsAll: "Every run",
		runsLong: "Runs over 1 minute",
		runsNone: "Never",
		text: "Show the text",
		textHint: "Off: only the session's name, for a shared screen",
		awakeGroup: "Keep awake",
		awake: "Keep this Mac awake",
		awakeWorking: "While agents work",
		awakeNever: "Only when I ask",
		battery: "On battery",
		batteryHint: "Below this, the Mac may sleep",
		batteryDownTo: (percent: number) => `Down to ${String(percent)}%`,
		batteryAny: "At any charge",
	},
});
