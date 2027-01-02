// What the facets share: a board with each app's newest deploy.
import {
	arr,
	type IdOf,
	method,
	nul,
	obj,
	opt,
	participant,
	type Static,
	str,
	viewer,
} from "@earendil-works/pi-roam/v1";
import { messages } from "./messages.ts";
import { deploysPlugin } from "./plugin.ts";

export const Deploy = obj({ app: str(), waitsFor: opt(str()) });

export type Deploy = Static<typeof Deploy>;

export const BoardKind = deploysPlugin.thing("board", {
	version: 1,
	make: { atLeast: participant },
	input: obj({}),
	state: { deploys: arr(Deploy) },
	methods: {
		start: method(obj({ app: str(), waitsFor: str() }), nul()),
		approve: method(obj({ app: str() }), nul()),
	},
	ticks: {
		read: { label: messages.message("tickRead"), gives: ["deploys"], atLeast: viewer },
		change: { label: messages.message("tickChange"), gives: ["read", "start", "approve"], atLeast: participant },
	},
});

export const BoardView = deploysPlugin.view("board");

export type BoardId = IdOf<typeof BoardKind>;

export const BoardId = str<BoardId>();
