// The page side: the button in the title bar, the settings, and what the watcher needs from an open page.
import { contribute, defineFacet, Me, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { type PreferenceView, PreferenceViews } from "@earendil-works/pi-roam/v1/web/preferences";
import { AlertText, AskAlerts, AwakeWhile, BatteryFloor, RunAlerts } from "./contract.ts";
import { messages } from "./messages.ts";
import { awayPlugin } from "./plugin.ts";
import { AwayButton } from "./src/button.tsx";
import { FollowAlerts, LookingHere } from "./src/page.tsx";
import { AskAlertsRow, AwakeRow, BatteryRow, RunAlertsRow, TextRow } from "./src/settings.tsx";

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, AwayButton);
	pageHold(self, LookingHere);
	pageHold(self, FollowAlerts);

	const alerts = messages.message("alertsGroup");
	const awake = messages.message("awakeGroup");

	const views: readonly PreferenceView[] = [
		{
			preference: AskAlerts,
			title: messages.message("asks"),
			description: messages.message("asksHint"),
			group: alerts,
			component: AskAlertsRow,
		},
		{
			preference: RunAlerts,
			title: messages.message("runs"),
			description: messages.message("runsHint"),
			group: alerts,
			component: RunAlertsRow,
		},
		{
			preference: AlertText,
			title: messages.message("text"),
			description: messages.message("textHint"),
			group: alerts,
			component: TextRow,
		},
		{
			preference: AwakeWhile,
			title: messages.message("awake"),
			description: messages.message("awakeHint"),
			group: awake,
			component: AwakeRow,
		},
		{
			preference: BatteryFloor,
			title: messages.message("battery"),
			description: messages.message("batteryHint"),
			group: awake,
			component: BatteryRow,
		},
	];

	// The watcher follows the owner's preferences alone: a guest's would do nothing.
	contribute(host, awayPlugin.id("preferences"), (part) => {
		const { me } = part.get(Me, {});
		const shown = part.writable<readonly PreferenceView[]>([]);

		part.on(me, ({ value }) => {
			shown.set(value.kind === "person" && value.owner ? views : []);
		});

		part.contribute(PreferenceViews, shown);
	});
});
