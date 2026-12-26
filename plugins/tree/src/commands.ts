import type { Command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import { treePlugin } from "../plugin.ts";
import { BranchIcon } from "./icons.tsx";

export const OpenTree: Command = {
	id: treePlugin.id("open"),
	title: messages.message("openTree"),
	icon: BranchIcon,
};
