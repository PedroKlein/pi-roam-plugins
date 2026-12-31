import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import type { Slide } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./notes.module.css";

/** What is said on a slide, below it. */
export function Notes({ slide }: { readonly slide: Slide }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<section className={styles["notes"]} data-notes="">
			<h2>{t("whatYouSay")}</h2>
			<p data-empty={slide.notes === "" || undefined}>{slide.notes === "" ? t("nothingToSay") : slide.notes}</p>
		</section>
	);
}
