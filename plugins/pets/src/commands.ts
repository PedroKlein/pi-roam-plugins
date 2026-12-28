// What a person can tell all pets at once, from Pi's commands.
import { AutoAwesomeIcon, type Command } from "@earendil-works/pi-roam/v1/web";
import { messages } from "../messages.ts";
import { petsPlugin } from "../plugin.ts";

export const CallOver: Command = {
	id: petsPlugin.id("call-over"),
	title: messages.message("callOver"),
	icon: AutoAwesomeIcon,
};

export const SendHome: Command = {
	id: petsPlugin.id("send-home"),
	title: messages.message("sendHome"),
	icon: AutoAwesomeIcon,
};
