// The plugin on the page: the form of an agent's questions, the answers as the conversation shows them, the
// details of options beside it, the tool's call line, and the tool switch's Settings.
import { agentTool, defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { ChatBubbleIcon, CheckRow, requestForm, ShapesIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import {
	composerPart,
	entryRenderer,
	SessionParts,
	sidePart,
	toolCard,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { AnswersEntry, Questions, TOOL_SWITCHES, ToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";
import { askPlugin } from "./plugin.ts";
import { AnswersCard } from "./src/answers-card.tsx";
import { AskForm } from "./src/ask-form.tsx";
import { DetailsTab } from "./src/details.tsx";
import { DetailsPane, spotRoute } from "./src/details-spot.ts";
import { WaitingChip } from "./src/waiting-chip.tsx";

export default defineFacet((_host, self) => {
	requestForm(self, Questions, AskForm, { icon: ChatBubbleIcon, keepDraft: true });
	entryRenderer(self, AnswersEntry, AnswersCard);
	composerPart(self, { slot: "below", part: askPlugin.id("waiting"), component: WaitingChip });

	self.contribute(SessionParts, [
		sidePart({
			token: DetailsPane,
			title: messages.message("details"),
			icon: ShapesIcon,
			component: DetailsTab,
			route: spotRoute,
			opens: "open",
		}),
	]);

	toolCard(self, agentTool(ToolsKind.name, "ask"), {
		describe: () => ({ kind: "tool", verb: messages.message("asked") }),
		running: () => ({ kind: "tool", verb: messages.message("asking") }),
		input: () => null,
		detail: () => null,
		callDetail: () => null,
	});

	switchesPage(self, ToolsKind, {
		makeRow: CheckRow,
		title: messages.message("tools"),
		icon: ChatBubbleIcon,
		switches: TOOL_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: { ask: { label: messages.message("toolAsk") } },
	});

	self.contribute(Translations, messages.translations);
});
