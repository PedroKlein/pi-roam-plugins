// What a page of the owner knows of their Mac: its microphone, and the session its box just opened.
import { uuidv7 } from "@earendil-works/pi-roam/v1";
import {
	type Held,
	useAction,
	useHeld,
	useLinks,
	useMe,
	useNarrowViewport,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { HostKeepsSignIn } from "@earendil-works/pi-roam/v1/web/chrome";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Mac, type MacNow } from "../contract.ts";

const NOW = ["now"] as const;
/** A session opened longer ago is no longer what brings the person here. */
const FRESH_MS = 20_000;
/** The names a browser has for the machine it runs on. */
const SAME_MACHINE = new Set(["localhost", "127.0.0.1", "[::1]"]);

interface MacHere {
	readonly now: MacNow;
	readonly act: Held<typeof Mac, typeof NOW>["plain"];
}

/** `undefined` until known, and for everyone but the owner. */
export function useMac(): MacHere | undefined {
	const me = useMe();
	const hold = useHeld(Mac, me?.kind === "person" && me.owner ? {} : undefined, NOW);

	return hold.kind === "ready" ? { now: hold.held.data.now, act: hold.held.plain } : undefined;
}

export interface Dictation {
	readonly isOn: boolean;
	readonly levels: readonly number[];
	readonly error: string | undefined;
	readonly toggle: () => void;
}

/**
 * Hands `onSaid` the words as they settle. `undefined` where nothing can listen: the microphone is the Mac's own, so
 * only a page on that Mac may open it.
 */
export function useDictation(onSaid: (words: string) => void): Dictation | undefined {
	const mac = useMac();
	const isNarrow = useNarrowViewport();
	const talking = useAction();
	const stopping = useAction();
	const [id, setId] = useState("");
	const given = useRef("");
	const heard = talking.pending && mac?.now.heard?.id === id ? mac.now.heard : null;
	const settled = heard?.text ?? "";

	const say = useRef(onSaid);

	const give = (words: string) => {
		const said = words.trimStart();

		if (said.length > given.current.length && said.startsWith(given.current)) {
			const next = said.slice(given.current.length);
			given.current = said;
			say.current(next);
		}
	};

	useEffect(() => {
		say.current = onSaid;
		give(settled);
	});

	if (mac === undefined || mac.now.languages.length === 0 || isNarrow || !SAME_MACHINE.has(location.hostname)) {
		return undefined;
	}

	const start = async () => {
		const next = uuidv7();
		setId(next);
		given.current = "";
		const said = await talking.run(async (context) => mac.act.talk({ id: next }, context));

		if (said.kind === "done") {
			given.current = given.current.trimEnd();
			give(said.value);
		}
	};

	return {
		isOn: talking.pending,
		levels: heard?.levels ?? [],
		error: talking.error ?? stopping.error,
		toggle: () => {
			void (talking.pending ? stopping.run(async (context) => mac.act.hush({ id }, context)) : start());
		},
	};
}

/** In the Mac app only, which Open brings to the front: a browser tab elsewhere stays where it is. */
export function FollowOpened(): null {
	const inApp = useRegistry(HostKeepsSignIn) === true;
	const opened = useMac()?.now.opened ?? null;
	const isVisible = useSyncExternalStore(onSeen, isSeen);
	const followed = useRef(0);
	const links = useLinks();

	useEffect(() => {
		if (
			!inApp ||
			opened === null ||
			!isVisible ||
			opened.at === followed.current ||
			Date.now() - opened.at > FRESH_MS
		) {
			return;
		}

		followed.current = opened.at;
		links.open({ kind: "workspace", workspace: opened.session });
	}, [inApp, opened, isVisible, links]);

	return null;
}

function onSeen(changed: () => void): () => void {
	document.addEventListener("visibilitychange", changed);

	return () => {
		document.removeEventListener("visibilitychange", changed);
	};
}

const isSeen = (): boolean => document.visibilityState === "visible";
