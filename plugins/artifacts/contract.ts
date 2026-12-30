// What only this plugin's own facets share.
import { obj, participant, str, type ThingId } from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { RowId, Words } from "./share/contract.ts";
import { artifactsPlugin } from "./share/plugin.ts";

/** A question to someone in a comment's thread, in their Inbox. `kind` is the artifact's. */
export const Asked = artifactsPlugin.request("asked", {
	version: 1,
	input: obj({ kind: str(), artifact: str<ThingId>(), comment: RowId, text: Words }),
	answer: obj({ text: Words }),
	answeredBy: { atLeast: participant },
	title: messages.message("askedTitle"),
	describe: ({ text }) => text,
});
