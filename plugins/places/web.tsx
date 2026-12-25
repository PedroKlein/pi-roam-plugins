// The plugin on the page: the two workspace kinds' look, the Config folder, Memory and Repos views, the tool switches'
// Settings, and its texts.
import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import {
	CheckRow,
	FolderOpenIcon,
	LayersIcon,
	LinkIcon,
	MemoryIcon,
	SettingsIcon,
	thingPage,
	workspacePage,
} from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import {
	ConfigKind,
	ConfigView,
	MemoryKind,
	MemoryView,
	PlaceView,
	Profile,
	ReposKind,
	ReposView,
	TOOL_SWITCHES,
	ToolsKind,
	Workstream,
} from "./contract.ts";
import { messages } from "./messages.ts";
import { ConfigScreen } from "./src/config-screen.tsx";
import { MemoryScreen } from "./src/memory-screen.tsx";
import { PlaceScreen } from "./src/place-screen.tsx";
import { ReposScreen } from "./src/repos-screen.tsx";

export default defineFacet((_host, self) => {
	const placeViews = [{ id: PlaceView, title: messages.message("place"), component: PlaceScreen }] as const;

	workspacePage(self, Profile, { title: messages.message("profile"), icon: LayersIcon, views: placeViews });
	workspacePage(self, Workstream, { title: messages.message("workstream"), icon: FolderOpenIcon, views: placeViews });

	thingPage(self, ConfigKind, {
		title: messages.message("config"),
		icon: SettingsIcon,
		views: [
			{
				id: ConfigView,
				title: messages.message("config"),
				area: "main",
				component: ConfigScreen,
				read: ["folder", "report"],
			},
		],
	});

	thingPage(self, MemoryKind, {
		title: messages.message("memory"),
		icon: MemoryIcon,
		views: [
			{ id: MemoryView, title: messages.message("memory"), area: "main", component: MemoryScreen, read: ["text"] },
		],
	});

	thingPage(self, ReposKind, {
		title: messages.message("repos"),
		icon: LinkIcon,
		views: [
			{
				id: ReposView,
				title: messages.message("repos"),
				area: "main",
				component: ReposScreen,
				read: ["repos", "references", "connections"],
			},
		],
	});

	switchesPage(self, ToolsKind, {
		makeRow: CheckRow,
		title: messages.message("tools"),
		icon: LayersIcon,
		switches: TOOL_SWITCHES,
		note: messages.message("toolsNote"),
		hiddenLine: messages.message("toolsHidden"),
		labels: {
			search: { label: messages.message("toolSearch") },
			read: { label: messages.message("toolRead") },
			remember: { label: messages.message("toolRemember") },
			track: { label: messages.message("toolTrack") },
			untrack: { label: messages.message("toolUntrack") },
			reference: { label: messages.message("toolReference") },
			unreference: { label: messages.message("toolUnreference") },
			connect: { label: messages.message("toolConnect") },
			disconnect: { label: messages.message("toolDisconnect") },
			import: { label: messages.message("toolImport") },
			export: { label: messages.message("toolExport") },
		},
	});

	self.contribute(Translations, messages.translations);
});
