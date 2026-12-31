// A coordinator beside the one its place has: from before a place had only one, or moved or brought back there.
import { Button } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ConfirmPopover, useLinks, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";
import { CoordinatorIcon } from "./icons.tsx";
import { usePlaceName } from "./place-coordinator.ts";
import { useCoordinators, useDeskId } from "./threads.ts";

const NOTHING = [] as const;

export function Second({ place, session }: { readonly place: WorkspaceId; readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [first] = useCoordinators(place) ?? [];
	const name = usePlaceName(place);
	const own = useWorkspace(session as string as WorkspaceId, NOTHING);
	const desk = useDeskId(session);
	const move = own.kind === "ready" ? own.held.can.move : undefined;

	if (first === undefined || first === session || name === undefined) {
		return null;
	}

	return (
		<div className={styles["second"]} data-second="">
			<h3>
				<CoordinatorIcon /> {t("hasOther", name)}
			</h3>
			<p className={styles["about"]}>{t("second")}</p>
			<div className={styles["actions"]}>
				{move === undefined || desk === undefined ? null : (
					<ConfirmPopover
						act={t("makeNormalAct")}
						onConfirm={async (context) => {
							await move.removeThing({ thing: desk }, context);
						}}
						text={t("makeNormalText")}
						title={t("makeNormalTitle")}
						trigger={<Button hierarchy="tertiary">{t("makeNormal")}</Button>}
					/>
				)}
				<Button
					hierarchy="primary"
					onClick={() => {
						links.open({ kind: "workspace", workspace: first });
					}}
				>
					{t("openTheCoordinator")}
				</Button>
			</div>
		</div>
	);
}
