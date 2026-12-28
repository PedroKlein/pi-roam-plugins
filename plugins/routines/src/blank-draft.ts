// A routine nobody has filled in yet.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Draft, LEAST } from "../contract.ts";

/** Starts by hand only, may do the least, and tells the Inbox. */
export const blankDraft = (place: WorkspaceId): Draft => ({
	place,
	name: "",
	zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
	starts: [],
	prompt: "",
	rounds: 1,
	...LEAST,
	tells: { to: { kind: "inbox" }, when: "news" },
});
