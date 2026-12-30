// Opens Guide from anywhere in Pi, through the commands (⌘K).
import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import {
	type Command,
	command,
	homePath,
	MenuBookIcon,
	navigate,
	pageHold,
	useCommand,
} from "@earendil-works/pi-roam/v1/web";
import { GuideApp } from "../contract.ts";
import { messages } from "../messages.ts";
import { guidePlugin } from "../plugin.ts";

const OpenGuide: Command = {
	id: guidePlugin.id("open"),
	title: messages.message("openGuide"),
	icon: MenuBookIcon,
};

/** Adds the command to every page. */
export function openCommand(self: FacetSelf): void {
	command(self, OpenGuide);
	pageHold(self, OpenGuideCommand);
}

function OpenGuideCommand(): null {
	useCommand(OpenGuide, () => {
		navigate(homePath([], GuideApp));
	});

	return null;
}
