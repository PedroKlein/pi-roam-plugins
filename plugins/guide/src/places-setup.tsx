// Making places with an agent, in a session of its own.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import styles from "./guide.module.css";
import type { Standings } from "./standing.ts";
import { usePlacesSetup, useSetupModel } from "./starting.ts";

export function PlacesSetup({ standings }: { readonly standings: Standings }): ReactNode {
	const { t } = useMessages(messages);
	const { model, runsOn } = useSetupModel(standings.providers);
	const setup = usePlacesSetup(model);

	return (
		<>
			<div className={styles["actions"]}>
				<Button
					data-setup-places=""
					disabled={model === undefined}
					hierarchy="primary"
					onClick={() => void setup.start()}
					pending={setup.pending}
				>
					{t("placesWithAgent")}
				</Button>
			</div>
			<ErrorLine text={setup.error} />
			<p className={styles["hint"]}>{runsOn === undefined ? t("providerMissing") : t("placesAgentText", runsOn)}</p>
		</>
	);
}
