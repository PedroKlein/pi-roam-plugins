// Setting up or changing the gateway: with an agent in a session of its own, or by hand.
import { Button } from "@earendil-works/elanor-react";
import { AddThing, ErrorLine, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { GATEWAY } from "./catalog.ts";
import styles from "./guide.module.css";
import type { Standings } from "./standing.ts";
import { useGatewaySetup, useSetupModel } from "./starting.ts";

export function GatewaySetup({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const { gateway, providers } = standings;
	const model = useSetupModel(providers);
	const setup = useGatewaySetup(gateway, model);
	const runsOn = providers.find(({ provider }) => provider === model?.provider)?.name;
	const isSet = standings.of("gateway") === "on";

	return (
		<>
			<div className={styles["actions"]}>
				<Button
					data-setup-gateway=""
					disabled={model === undefined}
					hierarchy="primary"
					onClick={() => void setup.start()}
					pending={setup.pending}
				>
					{isSet ? t("changeWithAgent") : t("withAgent")}
				</Button>
				<Myself gateway={gateway} label={isSet ? t("changeMyself") : t("myself")} pi={standings.pi} />
			</div>
			<ErrorLine text={setup.error} />
			<p className={styles["hint"]}>{runsOn === undefined ? t("providerMissing") : t("agentText", runsOn)}</p>
		</>
	);
}

function Myself(props: Pick<Standings, "gateway" | "pi"> & { readonly label: string }): ReactNode {
	const { gateway, pi, label } = props;
	const links = useLinks();
	const [open, setOpen] = useState(false);

	return (
		<>
			<Button
				hierarchy="secondary"
				onClick={() => {
					if (gateway === undefined) {
						setOpen(true);
					} else {
						links.open({ kind: "thing", workspace: pi, thing: gateway });
					}
				}}
			>
				{label}
			</Button>
			{open ? (
				<AddThing
					onAdded={(added) => {
						if (added.kind !== "thing") {
							return;
						}

						links.open({ kind: "thing", workspace: pi, thing: added.thing });
					}}
					onClose={() => {
						setOpen(false);
					}}
					start={{ kind: GATEWAY }}
					workspace={pi}
				/>
			) : null}
		</>
	);
}
