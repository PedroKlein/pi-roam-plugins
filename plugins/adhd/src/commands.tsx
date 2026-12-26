import type { FacetSelf } from "@earendil-works/pi-roam/v1";
import { AddIcon, ChatBubbleIcon, type Command, command, useCommand } from "@earendil-works/pi-roam/v1/web";
import type { SideCommandsProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { messages } from "../messages.ts";
import { adhdPlugin } from "../plugin.ts";
import { toSide } from "./mailbox.ts";
import type { Spot } from "./pane-spot.ts";

const AskOnTheSide: Command = {
	id: adhdPlugin.id("ask"),
	title: messages.message("askOnTheSide"),
	icon: ChatBubbleIcon,
	keys: ["mod+j"],
};

const NewSideChat: Command = {
	id: adhdPlugin.id("new"),
	title: messages.message("newSideChat"),
	icon: AddIcon,
};

/** Declares the side chat's commands. */
export function sideCommands(self: FacetSelf): void {
	command(self, AskOnTheSide);
	command(self, NewSideChat);
}

/** Handles them in a session: the side chat where it was left, or a new one, with the focus in its message box. */
export function SideCommands({ session, open }: SideCommandsProps<Spot>): null {
	useCommand(AskOnTheSide, () => {
		toSide.give(session, {});
		open();
	});

	useCommand(NewSideChat, () => {
		toSide.give(session, {});
		open("new");
	});

	return null;
}
