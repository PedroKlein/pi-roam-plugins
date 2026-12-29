// The plugin on the page: the plan's pane, the line under the message box, the cards of the agents' calls, and the form
// of a person's step.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { requestForm, thingPage } from "@earendil-works/pi-roam/v1/web";
import { composerPart, entryRenderer } from "@earendil-works/pi-roam/v1/web/transcript";
import { AnsweredEntry, PlanKind, PlanView, Review, YourStep } from "./contract.ts";
import { messages } from "./messages.ts";
import { planPlugin } from "./plugin.ts";
import { PLAN_READ } from "./src/acts.ts";
import { PlanIcon, YoursIcon } from "./src/icons.tsx";
import { AnsweredLine, planToolCards } from "./src/plan-cards.tsx";
import { PlanLine } from "./src/plan-line.tsx";
import { PlanPane } from "./src/plan-pane.tsx";
import { ReviewForm } from "./src/review-form.tsx";
import { StepForm } from "./src/step-form.tsx";
import { templatesOverPage } from "./src/templates-ways.tsx";

export default defineFacet((_host, self) => {
	thingPage(self, PlanKind, {
		title: messages.message("plan"),
		icon: PlanIcon,
		views: [{ id: PlanView, title: messages.message("plan"), area: "main", component: PlanPane, read: PLAN_READ }],
	});

	composerPart(self, { slot: "below", part: planPlugin.id("line"), component: PlanLine });
	planToolCards(self);
	templatesOverPage(self);
	entryRenderer(self, AnsweredEntry, AnsweredLine);
	requestForm(self, YourStep, StepForm, { icon: YoursIcon, keepDraft: true });
	requestForm(self, Review, ReviewForm, { icon: YoursIcon, keepDraft: true });
	self.contribute(Translations, messages.translations);
});
