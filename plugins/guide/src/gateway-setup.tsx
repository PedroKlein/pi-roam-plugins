// A gateway that has no models yet: an agent sets it up in a session of its own, or the person does it.
import { Button } from "@earendil-works/elanor-react";
import { AddThing, ErrorLine, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { GATEWAY } from "./catalog.ts";
import styles from "./guide.module.css";
import type { Standings } from "./standing.ts";
import { useGatewaySetup, useSetupModel } from "./starting.ts";

export function GatewaySetup(props: { readonly standings: Standings; readonly isOwner: boolean }): ReactNode {
	const { standings, isOwner } = props;
	const { t } = useMessages(messages);
	const { gateway, providers } = standings;
	const model = useSetupModel(providers);
	const setup = useGatewaySetup(gateway, model);
	const runsOn = providers.find(({ provider }) => provider === model?.provider)?.name;

	if (!isOwner) {
		return <p className={styles["quiet"]}>{t("ownerSetsUp")}</p>;
	}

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
					{t("withAgent")}
				</Button>
				<Myself gateway={gateway} pi={standings.pi} />
				<span className={styles["quiet"]}>{t("changeLater")}</span>
			</div>
			<ErrorLine text={setup.error} />
			<section className={styles["needs"]}>
				<h2>{t("whatItNeeds")}</h2>
				<ul className={styles["box"]}>
					<li>
						<div>
							<strong>{t("providerNeed")}</strong>
							<p>
								{providers.length === 0
									? t("providerMissing")
									: t(
											"providerHere",
											providers.map(({ name }) => name),
										)}
							</p>
						</div>
					</li>
					{runsOn === undefined ? null : (
						<li>
							<div>
								<strong>{t("requestsNeed")}</strong>
								<p>{t("requestsText", runsOn)}</p>
							</div>
						</li>
					)}
					<li>
						<div>
							<strong>{t("yesNeed")}</strong>
							<p>{t("yesText")}</p>
						</div>
					</li>
				</ul>
			</section>
		</>
	);
}

function Myself({ gateway, pi }: Pick<Standings, "gateway" | "pi">): ReactNode {
	const { t } = useMessages(messages);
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
				{t("myself")}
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
