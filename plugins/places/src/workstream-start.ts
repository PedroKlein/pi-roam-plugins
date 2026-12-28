import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { plugin, useComponent } from "@earendil-works/pi-roam/v1/web";
import { createElement, type ReactNode } from "react";
import { placesPlugin } from "../plugin.ts";

interface StartProps {
	readonly workspace: WorkspaceId;
	/** The page's own message box. */
	readonly start: ReactNode;
}

/** Drawn around a workstream's message box by another plugin, such as Coordinator. */
const Token = plugin(placesPlugin.name).component<StartProps>("workstream-start");

/** The message box, with what another plugin draws around it, if one does. */
export function WorkstreamStart(props: StartProps): ReactNode {
	const around = useComponent(Token);

	return around === undefined ? props.start : createElement(around, props);
}
