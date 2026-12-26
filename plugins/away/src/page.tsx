// What an open page of the owner does for the alerts: says what the person is looking at, and goes where an alert leads.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { useHeld, useLinks, useMe, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { HostKeepsSignIn } from "@earendil-works/pi-roam/v1/web/chrome";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Away, INBOX, Looking } from "../contract.ts";

/** The coding app's own segment for its Inbox, a request's id after it. */
const INBOX_SEGMENT = "~inbox";

/** An alert opened longer ago is no longer what brings the person here. */
const FRESH_MS = 20_000;

const NOTHING = [] as const;
const OPENED = ["opened"] as const;

/** Whether the person is the Pi's owner, whose Mac this is about. */
export function useIsOwner(): boolean {
	const me = useMe();

	return me?.kind === "person" && me.owner;
}

/** The workspace the page shows, sessions among them. */
export function useShownWorkspace(): WorkspaceId | undefined {
	const route = useRoute();

	return route.kind === "target" && route.target.kind === "workspace" ? route.target.workspace : undefined;
}

export function LookingHere(): null {
	const owner = useIsOwner();
	const focused = useSyncExternalStore(onFocusChange, isFocused);
	const route = useRoute();
	const shown = useShownWorkspace();
	const inInbox = route.kind !== "unknown" && route.piece[0] === INBOX_SEGMENT;
	useHeld(Looking, owner && focused ? { at: inInbox ? INBOX : (shown ?? "") } : undefined, NOTHING);

	return null;
}

/** In the Mac app only, which the click brings to the front: a browser tab elsewhere stays where it is. */
export function FollowAlerts(): null {
	const owner = useIsOwner();
	const inApp = useRegistry(HostKeepsSignIn) === true;
	const hold = useHeld(Away, owner && inApp ? {} : undefined, OPENED);
	const opened = hold.kind === "ready" ? hold.held.data.opened : null;
	const visible = useSyncExternalStore(onFocusChange, isVisible);
	const followed = useRef(0);
	const links = useLinks();

	useEffect(() => {
		if (opened === null || !visible || opened.at === followed.current || Date.now() - opened.at > FRESH_MS) {
			return;
		}

		followed.current = opened.at;

		const { session, request } = opened.place;

		links.open(
			{ kind: "workspace", workspace: session },
			request === null ? undefined : { kind: "app", app: CodingApp, piece: [INBOX_SEGMENT, request] },
		);
	}, [opened, visible, links]);

	return null;
}

function onFocusChange(changed: () => void): () => void {
	window.addEventListener("focus", changed);
	window.addEventListener("blur", changed);
	document.addEventListener("visibilitychange", changed);

	return () => {
		window.removeEventListener("focus", changed);
		window.removeEventListener("blur", changed);
		document.removeEventListener("visibilitychange", changed);
	};
}

function isVisible(): boolean {
	return document.visibilityState === "visible";
}

function isFocused(): boolean {
	return isVisible() && document.hasFocus();
}
