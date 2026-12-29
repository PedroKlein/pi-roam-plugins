// The way to Web's settings, where a person types its key. It never goes through a chat.
import { Button } from "@earendil-works/elanor-react";
import { useLinks, useMe } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Standings } from "./standing.ts";

export function WebAction(props: { readonly standings: Standings; readonly label: string }): ReactNode {
	const { standings, label } = props;
	const { pi, web } = standings;
	const links = useLinks();
	const me = useMe();

	return me?.kind !== "person" || !me.owner || web === undefined ? null : (
		<Button
			data-web-key=""
			hierarchy="secondary"
			onClick={() => {
				links.open({ kind: "thing", workspace: pi, thing: web }, { kind: "settings" });
			}}
		>
			{label}
		</Button>
	);
}
