// A coordinator's icon and its place on top in Pi's sidebar, and the icon in the title bar. Pi lets a plugin mark only a
// whole kind of rows, so this styles Pi's own ones: when Pi draws them in another way, only the marks are gone.
import { PI_WORKSPACE } from "@earendil-works/pi-roam/v1";
import { useAction, useSelection } from "@earendil-works/pi-roam/v1/web";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { type ReactNode, useEffect } from "react";
import { Desks } from "../contract.ts";
import { ICON_URL } from "./icons.tsx";

const ICON = `content:"";display:inline-block;inline-size:16px;block-size:16px;margin-inline-end:6px;vertical-align:-3px;background:currentColor;mask:url("${ICON_URL}") center/contain no-repeat`;

export function Marks(): ReactNode {
	const desks = useSelection(Desks, { workspace: PI_WORKSPACE });
	const route = useRoute();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { run } = useAction();
	const more = desks.kind === "ready" && desks.moreAfter ? desks.more : undefined;
	// The oldest first, so a place's own is above a second one.
	const sessions = desks.kind === "ready" ? desks.rows.map(({ parent }) => parent) : [];
	const shown = route.kind === "target" && route.target.kind === "workspace" ? route.target.workspace : undefined;

	const css = [
		...sessions.flatMap((session, index) => [
			`[data-coding-item="${session}"]{order:${String(index - sessions.length)}}`,
			`[data-coding-row="${session}"] [data-coding-row-name]::before{${ICON}}`,
		]),
		...(sessions.some((session) => session === shown) ? [`[data-coding-title="session"]::before{${ICON}}`] : []),
	].join("\n");

	useEffect(() => {
		if (more !== undefined) {
			void run(more);
		}
	}, [more, run]);

	// The page's security policy refuses a style element.
	useEffect(() => {
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(css);
		document.adoptedStyleSheets.push(sheet);

		return () => {
			document.adoptedStyleSheets = document.adoptedStyleSheets.filter((each) => each !== sheet);
		};
	}, [css]);

	return null;
}
