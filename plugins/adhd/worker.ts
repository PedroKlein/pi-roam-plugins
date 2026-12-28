// The plugin on a session's worker: the side chats, their tools, what they are told of the main chat, and what its model
// does for a person who writes something down or comes back.
import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { adhdPlugin } from "./plugin.ts";
import { Answered, noteAnswers, Owner, serveSideChats } from "./src/chats.ts";
import { serveHelper } from "./src/helper.ts";
import { Hidden, Reading } from "./src/reading.ts";
import { Write } from "./src/writing.ts";

export default defineFacet((host) => {
	contribute(host, adhdPlugin.id("agent"), (part) => {
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: adhdPlugin.id("agent"),
				tasks: [Owner, Answered, Write],
				hooks: [noteAnswers],
			}),
			Reading,
			Hidden,
		]);
	});

	serveSideChats(host);
	serveHelper(host);
});
