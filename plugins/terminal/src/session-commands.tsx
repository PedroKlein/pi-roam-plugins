// The apps' commands and keys in a session, wherever the focus is in it.

import type { TerminalId } from "@earendil-works/pi-roam/v1/terminals";
import { useCommand, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import type { SideCommandsProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import { AppKeys, OpenAnApp, useDeclared } from "./app-commands.tsx";
import { type PlaceApps, useAppsHere } from "./apps-here.ts";
import { chatShown } from "./beside.ts";
import { OpenRoute } from "./routes.ts";
import { type SessionHere, useSessionHere } from "./session-here.ts";
import { useOpen } from "./use-open.ts";

export function SessionCommands({ session, open }: SideCommandsProps<TerminalId | undefined>): ReactNode {
	const here = useSessionHere(session);
	const places = useAppsHere(session);
	const isNarrow = useNarrowViewport();

	useCommand(OpenAnApp, () => {
		openModalRoute(OpenRoute, [session]);
	});

	useEffect(() => (isNarrow ? undefined : chatShown(session, { showBeside: open })), [session, open, isNarrow]);

	return here === undefined || places === undefined ? null : <Apps here={here} places={places} />;
}

interface AppsProps {
	readonly here: SessionHere;
	readonly places: readonly PlaceApps[];
}

function Apps({ here, places }: AppsProps): ReactNode {
	const { open } = useOpen(here);
	const apps = places.flatMap((place) => place.apps);

	useDeclared(here.session, apps);

	return <AppKeys apps={apps} onOpen={async (app) => open(app, app.shows)} />;
}
