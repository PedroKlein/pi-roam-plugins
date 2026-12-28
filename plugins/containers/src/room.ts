// What the Routines plugin asks of a plugin that gives each run a place of its own. An exact copy of its `Room`.
import {
	editor,
	method,
	nul,
	obj,
	PersonId,
	plugin,
	str,
	union,
	viewer,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Location } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "../messages.ts";

const routinesPlugin = plugin("pedroklein.routines");
const RunId = str({ min: 1, max: 100 });

/** Gives each run of a routine a place of its own to work in. */
export const Room = routinesPlugin.interface("room", {
	version: 1,
	state: { label: str() },
	methods: {
		open: method(
			obj({ run: RunId, name: str(), routine: WorkspaceId, person: PersonId, at: union([Location, nul()]) }),
			union([obj({ at: Location, branch: str() }), nul()]),
		),
		close: method(obj({ run: RunId, routine: WorkspaceId, person: PersonId }), obj({ branch: str() })),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["label"], atLeast: viewer },
		work: { label: messages.message("tickWork"), gives: ["read", "open", "close"], atLeast: editor, for: "people" },
	},
});
