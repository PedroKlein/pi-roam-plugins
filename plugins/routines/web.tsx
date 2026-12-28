// The plugin on the page: every routine, one routine's page, the cards of a draft, a pause and a result, and the line of a
// session's wake-up.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	BoltIcon,
	CalendarMonthIcon,
	HistoryIcon,
	requestForm,
	SettingsIcon,
	SmartToyIcon,
	TerminalIcon,
	thingPage,
	workspacePage,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailRows } from "@earendil-works/pi-roam/v1/web/coding";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	Agent,
	Approve,
	Check,
	CommandLine,
	Desk,
	NewRoutine,
	Paused,
	RoamEvent,
	Routine,
	RoutinesView,
	RoutineView,
	Rules,
	Schedule,
	Steps,
	Told,
	WakeUp,
	Watch,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { routinesPlugin } from "./plugin.ts";
import { ApproveForm } from "./src/approve-form.tsx";
import { DraftForm } from "./src/draft-form.tsx";
import { RoutinesPage, WaitingCount } from "./src/list-page.tsx";
import { PausedForm } from "./src/paused-form.tsx";
import { ResultForm } from "./src/result-form.tsx";
import { RoutinePage } from "./src/routine-page.tsx";
import { WakeLine } from "./src/wake-line.tsx";

export default defineFacet((_host, self) => {
	workspacePage(self, Routine, {
		title: messages.message("routine"),
		icon: HistoryIcon,
		views: [{ id: RoutineView, title: messages.message("routine"), component: RoutinePage }],
	});

	thingPage(self, Desk, {
		title: messages.message("routines"),
		icon: HistoryIcon,
		views: [{ id: RoutinesView, title: messages.message("routines"), area: "main", component: RoutinesPage }],
	});

	// No views of their own: the routine's page shows them.
	thingPage(self, Rules, { title: messages.message("rules"), icon: SettingsIcon, views: [] });
	thingPage(self, Agent, { title: messages.message("agent"), icon: SmartToyIcon, views: [] });
	thingPage(self, CommandLine, { title: messages.message("commandLabel"), icon: TerminalIcon, views: [] });
	thingPage(self, Steps, { title: messages.message("severalSteps"), icon: HistoryIcon, views: [] });
	thingPage(self, Schedule, { title: messages.message("schedule"), icon: CalendarMonthIcon, views: [] });
	thingPage(self, Check, { title: messages.message("checks"), icon: TerminalIcon, views: [] });
	thingPage(self, RoamEvent, { title: messages.message("event"), icon: BoltIcon, views: [] });
	thingPage(self, Watch, { title: messages.message("watch"), icon: BoltIcon, views: [] });
	thingPage(self, WakeUp, { title: messages.message("wakeUp"), icon: HistoryIcon, views: [] });

	requestForm(self, NewRoutine, DraftForm, { icon: HistoryIcon, keepDraft: true });
	requestForm(self, Paused, PausedForm, { icon: HistoryIcon });
	requestForm(self, Approve, ApproveForm, { icon: HistoryIcon, keepDraft: true });
	requestForm(self, Told, ResultForm, { icon: HistoryIcon });
	composerPart(self, { slot: "below", part: routinesPlugin.id("wake-up-line"), component: WakeLine });

	self.contribute(CodingRailRows, [{ kind: Desk.name, line: WaitingCount }]);

	self.contribute(Translations, messages.translations);
});
