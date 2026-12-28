// Another plugin's parts of a routine: a trigger that saw one paper, a work without a session, and one that never ends and costs $2.
// A Participant may make the first thing below, which is no part of a routine.
import { editor, obj, participant } from "@earendil-works/pi-roam/v1";
import { Trigger, Work } from "../../plugins/routines/contract.ts";
import { partsPlugin } from "./plugin.ts";

export const Remark = partsPlugin.thing("remark", {
	version: 1,
	make: { atLeast: participant },
	ticks: {},
	input: obj({}),
});

export const PaperAdded = partsPlugin.thing("paper-added", {
	implements: Trigger,
	version: 1,
	make: { atLeast: editor },
	ticks: {},
	input: obj({}),
});

export const Reindex = partsPlugin.thing("reindex", {
	implements: Work,
	version: 1,
	make: { atLeast: editor },
	ticks: {},
	input: obj({}),
});

export const Endless = partsPlugin.thing("endless", {
	implements: Work,
	version: 1,
	make: { atLeast: editor },
	ticks: {},
	input: obj({}),
});
