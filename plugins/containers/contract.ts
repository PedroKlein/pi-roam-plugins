// The two kinds: what makes a container for each run of a routine, and one such container as a machine of Pi.
import { arr, editor, type IdOf, lit, method, obj, type Static, str, union, viewer } from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";
import { Location } from "@earendil-works/pi-roam/v1/harness";
import { messages } from "./messages.ts";
import { containersPlugin } from "./plugin.ts";
import { Room } from "./src/room.ts";

const Named = str({ min: 1, max: 253, pattern: "^[A-Za-z0-9][A-Za-z0-9_.:@/-]*$" });

export const Engine = union([
	/** With the engine that `docker` on this device talks to. */
	obj({ kind: lit("docker") }),
	/** Never the context `kubectl` happens to be in. */
	obj({ kind: lit("kubernetes"), context: Named, namespace: Named }),
]);

/** What runs the containers. */
export type Engine = Static<typeof Engine>;

export const Making = obj({
	/** Has to have a shell, and git for a routine that works in a repository. */
	image: Named,
	engine: Engine,
});

/** How containers are made. */
export type Making = Static<typeof Making>;

/** Gives each run of a routine a container of its own. */
export const Containers = containersPlugin.thing("containers", {
	implements: Room,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { making: Making },
	methods: { setMaking: method(Making) },
	ticks: {
		see: { label: messages.message("tickRead"), gives: ["read", "making"], atLeast: viewer },
		edit: { label: messages.message("tickEdit"), gives: ["see", "setMaking"], atLeast: editor, for: "people" },
	},
	input: Making,
});

export const Box = obj({
	name: str(),
	/** The command, by its full path, that runs what follows it inside. */
	inside: arr(str()),
	/** The command that removes it. */
	remove: arr(str()),
	/** Where its code comes from, and the branch there that its commits go back to. */
	from: Location,
	branch: str(),
});

/** A container, as commands of this device reach it. */
export type Box = Static<typeof Box>;

/** One container, as a machine. Made by the server for a run, and gone with it. */
export const Container = containersPlugin.thing("container", {
	implements: Machine,
	version: 1,
	make: { atLeast: editor, for: "people" },
	state: { inside: arr(str()) },
	ticks: {
		reach: { label: messages.message("tickReach"), gives: ["inside"], atLeast: viewer, for: "agents" },
	},
	input: Box,
});

/** The id of a container. */
export type ContainerId = IdOf<typeof Container>;
