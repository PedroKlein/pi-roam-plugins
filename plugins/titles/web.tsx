// The page side: Pi's own session title in the title bar, also while the sidebar is open.
import { defineFacet, sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { pageHold, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { CodingScreenTitle } from "@earendil-works/pi-roam/v1/web/coding";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactElement, useMemo } from "react";

const INFO = ["info"] as const;

export default defineFacet((_host, self) => {
	pageHold(self, ShownSessionTitle);
});

function ShownSessionTitle(): ReactElement | null {
	const route = useRoute();
	const shown = route.kind === "target" && route.target.kind === "workspace" ? route.target.workspace : undefined;
	const hold = useWorkspace(shown, INFO);
	const isSession = hold.kind === "ready" && hold.held.data.info.kind === SessionWorkspace.name;

	const shows = useMemo(
		() => (shown === undefined ? undefined : ({ kind: "session", session: sessionOf(shown) } as const)),
		[shown],
	);

	return isSession && shows !== undefined ? <CodingScreenTitle BuiltIn={Nothing} shows={shows} /> : null;
}

function Nothing(): null {
	return null;
}
