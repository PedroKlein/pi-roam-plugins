import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import styles from "./empty.module.css";

/** In place of the slides while there are none. */
export function Empty(): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["empty"]}>
			<strong>{t("nothingYet")}</strong>
			{t("nothingYetAbout")}
		</div>
	);
}
