// The names a gateway gives, each with who answers for it, the first one first.
import type { Static, ThingId } from "@earendil-works/pi-roam/v1";
import { useAction, useHost, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { Bench, type GatewayName } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./guide.module.css";
import type { Standings } from "./standing.ts";

export function GatewayNames(props: {
	readonly gateway: ThingId;
	readonly providers: Standings["providers"];
}): ReactNode {
	const { gateway, providers } = props;
	const { t } = useMessages(messages);
	const host = useHost();
	// eslint-disable-next-line @typescript-eslint/unbound-method -- it stays the same function; only its type is a method
	const { overlap } = useAction();
	const [names, setNames] = useState<readonly Static<typeof GatewayName>[]>([]);

	useEffect(() => {
		void overlap(async (context) =>
			host.root(async (ctx) => (await ctx.get(Bench, {})).names({ thing: gateway }, ctx), context),
		).then((answer) => {
			setNames(answer.kind === "done" ? answer.value : []);
		});
	}, [host, gateway, overlap]);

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
