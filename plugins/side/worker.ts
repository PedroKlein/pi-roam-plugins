// The plugin on a session's worker: the side chats, their tools, and what they are told of the main chat.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { sidePlugin } from "./plugin.ts";
import { WriteBrief } from "./src/brief.ts";
import { Answered, noteAnswers, Owner, serveSideChats } from "./src/chats.ts";
import { Hidden, Reading } from "./src/reading.ts";

export default defineFacet((host) => {
	contribute(host, sidePlugin.id("agent"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: sidePlugin.id("agent"),
				tasks: [Owner, Answered, WriteBrief],
				hooks: [noteAnswers],
			}),
			Reading,
			Hidden,
		]);
	});

	serveSideChats(host);
});
