// The plugin on the page: the list and its row in the sidebar, and the line and the pane in a session.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { modalRouteView } from "@earendil-works/pi-roam/v1/web/kit";
import { composerPart, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "./messages.ts";
import { pullRequestsPlugin } from "./plugin.ts";
import { PullIcon } from "./src/icons.tsx";
import { PullPane, PullTab } from "./src/pull-pane.tsx";
import { PullsPage, PullsRoute } from "./src/pulls-page.tsx";
import { RailRow } from "./src/rail-row.tsx";
import { SessionLine } from "./src/session-line.tsx";

export default defineFacet((_host, self) => {
	modalRouteView(self, { id: PullsRoute, component: PullsPage });

	self.contribute(CodingRailSections, [
		{ slot: "header", part: pullRequestsPlugin.id("row"), order: 5, component: RailRow },
	]);

	self.contribute(SessionParts, [
		sidePart({
			token: PullPane,
			title: messages.message("pullRequest"),
			icon: PullIcon,
			component: PullTab,
		}),
	]);

	composerPart(self, { slot: "below", part: pullRequestsPlugin.id("line"), component: SessionLine });
	self.contribute(Translations, messages.translations);
});
