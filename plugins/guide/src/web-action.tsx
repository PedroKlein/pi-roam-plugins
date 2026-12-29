// The way to Web's settings, where a person types its key. It never goes through a chat.
import { Button } from "@earendil-works/elanor-react";
import { useLinks, useMe, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import type { Standings } from "./standing.ts";

export function WebAction(props: {
	readonly standings: Standings;
	readonly hierarchy: "primary" | "secondary";
}): ReactNode {
	const { standings, hierarchy } = props;
	const { pi, web } = standings;
	const { t } = useMessages(messages);
	const links = useLinks();
	const me = useMe();

	return me?.kind !== "person" || !me.owner || web === undefined ? null : (
		<Button
			data-web-key=""
			hierarchy={hierarchy}
			onClick={() => {
				links.open({ kind: "thing", workspace: pi, thing: web }, { kind: "settings" });
			}}
		>
			{t("addKey")}
		</Button>
	);
}
