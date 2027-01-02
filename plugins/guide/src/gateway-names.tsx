// The names a gateway gives, each with who answers for it, the first one first.
import type { ThingId } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { Bench } from "../contract.ts";
import { messages } from "../messages.ts";
import { useAsked } from "./asked.ts";
import styles from "./guide.module.css";
import type { Standings } from "./standing.ts";

export function GatewayNames(props: {
	readonly gateway: ThingId;
	readonly providers: Standings["providers"];
}): ReactNode {
	const { gateway, providers } = props;
	const { t } = useMessages(messages);
	const names = useAsked(async (ctx) => (await ctx.get(Bench, {})).names({ thing: gateway }, ctx), gateway) ?? [];

	const calledOf = (id: string): string =>
		providers.find(({ provider }) => (provider as string) === id)?.name ?? t("providerGone");

	return names.length === 0 ? null : (
		<dl className={styles["names"]}>
			{names.map(({ alias, providers: ids }) => (
				<div key={alias}>
					<dt>{alias}</dt>
					<dd>{ids.map(calledOf).join(t("whoThen"))}</dd>
				</div>
			))}
		</dl>
	);
}
