import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import styles from "./side.module.css";

/** The line in a side chat where it was told of the main chat. */
export function NewsLine({ entry }: EntryRendererProps<{ readonly at: number }>): ReactNode {
	const { t } = useMessages(messages);

	return (
		<div className={styles["news"]} data-side-news="">
			{t("knows", entry.data.at)}
		</div>
	);
}
