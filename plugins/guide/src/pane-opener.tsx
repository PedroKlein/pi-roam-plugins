// Opens the pane beside a setup session by itself, once.
import { bool, type SessionId } from "@earendil-works/pi-roam/v1";
import { plugin, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { type ComposerButtonProps, useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useEffect } from "react";
import { GuidePane } from "../contract.web.ts";
import { guidePlugin } from "../plugin.ts";
import { useRun } from "./run-here.ts";

const Opened = plugin(guidePlugin.name).pageSlot("opened", {
	initial: false,
	stored: { version: 1, schema: bool() },
});

export function PaneOpener({ where: { session } }: ComposerButtonProps): ReactNode {
	return session === undefined ? null : <InSession session={session} />;
}

function InSession({ session }: { readonly session: SessionId }): null {
	const side = useSessionSide();
	const kind = useRun(session)?.tour.kind;
	const isSetup = kind !== undefined && kind !== "demo";
	const [opened, setOpened] = usePageSlot(Opened, session);

	useEffect(() => {
		if (isSetup && side !== undefined && !opened) {
			setOpened(true);
			side.open(GuidePane, undefined, { focus: false });
		}
	}, [isSetup, side, opened, setOpened]);

	return null;
}
