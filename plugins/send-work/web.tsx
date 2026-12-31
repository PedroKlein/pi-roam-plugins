// The plugin on the page: the page to send work from, and the way to it.
import { contribute, defineFacet, Me, Translations } from "@earendil-works/pi-roam/v1";
import { pageHold, workspacePage } from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { type PreferenceView, PreferenceViews } from "@earendil-works/pi-roam/v1/web/preferences";
import { composerPart } from "@earendil-works/pi-roam/v1/web/transcript";
import { FindsWith, KeptFor, OpensWith, SendView, Speaks, Temporary } from "./contract.ts";
import { messages } from "./messages.ts";
import { sendWorkPlugin } from "./plugin.ts";
import { HourglassIcon } from "./src/icons.tsx";
import { FollowOpened } from "./src/mac-here.ts";
import { ComposerMic } from "./src/mic.tsx";
import { SendPage } from "./src/page.tsx";
import { RailRow } from "./src/rail-row.tsx";
import { KeptRow, LanguageRow, ModelRow, ShortcutRow } from "./src/settings.tsx";

export default defineFacet((host, self) => {
	self.contribute(Translations, messages.translations);

	workspacePage(self, Temporary, {
		title: messages.message("temporary"),
		icon: HourglassIcon,
		views: [{ id: SendView, title: messages.message("sendWork"), component: SendPage }],
	});

	self.contribute(CodingRailSections, [
		{ slot: "header", part: sendWorkPlugin.id("row"), order: 1, component: RailRow },
	]);

	composerPart(self, { slot: "controls", part: sendWorkPlugin.id("mic"), component: ComposerMic });
	pageHold(self, FollowOpened);

	const group = messages.message("sendWork");

	const everyones: readonly PreferenceView[] = [
		{
			preference: FindsWith,
			title: messages.message("findsWith"),
			description: messages.message("findsWithHint"),
			group,
			component: ModelRow,
		},
		{
			preference: KeptFor,
			title: messages.message("kept"),
			description: messages.message("keptHint"),
			group,
			component: KeptRow,
		},
	];

	const shortcut: PreferenceView = {
		preference: OpensWith,
		title: messages.message("shortcut"),
		description: messages.message("shortcutHint"),
		group,
		component: ShortcutRow,
	};

	const language: PreferenceView = {
		preference: Speaks,
		title: messages.message("language"),
		description: messages.message("languageHint"),
		group,
		component: LanguageRow,
	};

	// The Mac is the owner's: nobody else's shortcut or language would do anything.
	contribute(host, sendWorkPlugin.id("preferences"), (part) => {
		const { me } = part.get(Me, {});
		const shown = part.writable(everyones);

		part.on(me, ({ value }) => {
			shown.set(value.kind === "person" && value.owner ? [shortcut, language, ...everyones] : everyones);
		});

		part.contribute(PreferenceViews, shown);
	});
});
