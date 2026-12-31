// The plugin on the page: how a coordinator is made, its threads beside the chat, and its part of a Workstream's page.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	CallSplitIcon,
	Components,
	componentOf,
	MakeElsewhere,
	pageHold,
	requestForm,
	thingPage,
} from "@earendil-works/pi-roam/v1/web";
import { modalRouteView, openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { composerPart, entryRenderer, SessionParts, sidePart } from "@earendil-works/pi-roam/v1/web/transcript";
import { Arrived, Desk, Posted, Report, SendLetter } from "./contract.ts";
import { messages } from "./messages.ts";
import { coordinatorPlugin } from "./plugin.ts";
import { CoordinatorIcon } from "./src/icons.tsx";
import { ArrivedCard, PostedLine } from "./src/letter-cards.tsx";
import { LetterForm } from "./src/letter-form.tsx";
import { Marks } from "./src/marks.tsx";
import { NewCoordinator, NewCoordinatorDialog, placeRoute } from "./src/new-coordinator.tsx";
import { ReportCard } from "./src/report-card.tsx";
import { ThreadsButton } from "./src/threads-button.tsx";
import { ThreadsPane, ThreadsTab } from "./src/threads-pane.tsx";
import { coordinatorToolCards } from "./src/tool-cards.tsx";
import { PlaceStart, SendTo, WorkstreamStart } from "./src/workstream-start.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, Desk, { title: messages.message("coordinator"), icon: CoordinatorIcon, views: [] });

	self.contribute(MakeElsewhere, [
		{
			kind: Desk.name,
			open: (place) => {
				openModalRoute(NewCoordinator, [place]);
			},
		},
	]);

	modalRouteView(self, { id: NewCoordinator, component: NewCoordinatorDialog, route: placeRoute });

	self.contribute(SessionParts, [
		sidePart({
			token: ThreadsPane,
			title: messages.message("threads"),
			icon: CallSplitIcon,
			component: ThreadsTab,
			opens: "open",
		}),
	]);

	entryRenderer(self, Report, ReportCard);
	entryRenderer(self, Arrived, ArrivedCard);
	entryRenderer(self, Posted, PostedLine);
	coordinatorToolCards(self);
	requestForm(self, SendLetter, LetterForm, { icon: CoordinatorIcon, keepDraft: true });
	self.contribute(Components, [componentOf(PlaceStart, WorkstreamStart)]);
	composerPart(self, { slot: "below", part: coordinatorPlugin.id("threads-button"), component: ThreadsButton });
	composerPart(self, { slot: "controls", part: coordinatorPlugin.id("send-to"), component: SendTo });
	pageHold(self, Marks);
	self.contribute(Translations, messages.translations);
});
