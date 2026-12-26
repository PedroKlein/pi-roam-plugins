// The page side: the button in the title bar, the settings, and what the watcher needs from an open page.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { AlertText, AskAlerts, AwakeWhile, BatteryFloor, RunAlerts } from "./contract.ts";
import { messages } from "./messages.ts";
import { AwayButton } from "./src/button.tsx";
import { FollowAlerts, LookingHere } from "./src/page.tsx";
import { AskAlertsRow, AwakeRow, BatteryRow, RunAlertsRow, TextRow } from "./src/settings.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	pageHold(self, AwayButton);
	pageHold(self, LookingHere);
	pageHold(self, FollowAlerts);

	const alerts = messages.message("alertsGroup");
	const awake = messages.message("awakeGroup");

	preferenceView(self, {
		preference: AskAlerts,
		title: messages.message("asks"),
		description: messages.message("asksHint"),
		group: alerts,
		component: AskAlertsRow,
	});

	preferenceView(self, {
		preference: RunAlerts,
		title: messages.message("runs"),
		description: messages.message("runsHint"),
		group: alerts,
		component: RunAlertsRow,
	});

	preferenceView(self, {
		preference: AlertText,
		title: messages.message("text"),
		description: messages.message("textHint"),
		group: alerts,
		component: TextRow,
	});

	preferenceView(self, {
		preference: AwakeWhile,
		title: messages.message("awake"),
		description: messages.message("awakeHint"),
		group: awake,
		component: AwakeRow,
	});

	preferenceView(self, {
		preference: BatteryFloor,
		title: messages.message("battery"),
		description: messages.message("batteryHint"),
		group: awake,
		component: BatteryRow,
	});
});
