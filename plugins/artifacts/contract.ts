// What only this plugin's own facets share.
import {
	arr,
	described,
	editor,
	type IdOf,
	method,
	obj,
	oneOf,
	opt,
	participant,
	type Static,
	str,
	type ThingId,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { RowId, Words } from "./share/contract.ts";
import { GoodScreen, Rule, System, SystemPart, Token } from "./share/looks.ts";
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

export const SystemChange = {
	about: opt(described(str({ min: 1, max: 1000 }), "How it feels and who uses it, in two sentences.")),
	scheme: opt(described(oneOf("light", "dark"), "What it is by default.")),
	tokens: opt(
		described(
			arr(Token, { max: 200 }),
			"Values with a job, by name: added, or changed where the name exists. `main` in place of a colour's name, `dark` " +
				"for its dark version, `choices` for others worth trying.",
		),
	),
	css: opt(described(str({ max: 200_000 }), "The classes the parts are made of. Replaces what was there.")),
	parts: opt(described(arr(SystemPart, { max: 80 }), "Added, or changed where the name exists.")),
	rules: opt(described(arr(Rule, { max: 60 }), "All of them: replaces what was there.")),
	screens: opt(described(arr(GoodScreen, { max: 6 }), "Good screens to copy. Added, or changed by title.")),
	remove: opt(
		described(arr(str({ min: 1, max: 120 }), { max: 100 }), "Tokens, parts and good screens to take out, by name."),
	),
};

export const Changes = obj(SystemChange);

/** What to change in a design system; what is left out stays. */
export type SystemChanges = Static<typeof Changes>;

/** A design system: how a product looks and speaks. Kept in a project, it is there for every session below. */
export const SystemKind = artifactsPlugin.thing("system", {
	version: 1,
	make: { atLeast: editor },
	input: obj({ system: System }),
	state: { system: System },
	methods: { write: method(Changes), replace: method(obj({ system: System })) },
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["system"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["read", "write", "replace"], atLeast: editor },
	},
});

/** A design system's id. */
export type SystemId = IdOf<typeof SystemKind>;

export const SystemId = str<SystemId>();

export const SystemView = artifactsPlugin.view("system");

/** The empty page a piece is drawn in. */
export const FRAME = artifactsPlugin.route("frame");

/** The icons and fonts of the looks. */
export const KIT = artifactsPlugin.route("kit");
