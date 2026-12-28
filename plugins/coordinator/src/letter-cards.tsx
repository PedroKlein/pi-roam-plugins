// What coordinators wrote each other, in the chat: what arrived, and what became of a message from here.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { CheckIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { EntryRendererProps } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { ArrivedData, PostedData } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";

export const ArrivedCard = ({ entry }: EntryRendererProps<ArrivedData>): ReactNode => (
	<Markdown text={entry.data.text} />
);

export function PostedLine({ entry }: EntryRendererProps<PostedData>): ReactNode {
	const { t } = useMessages(messages);
	const { state, to, answer, why } = entry.data;

	const line = {
		sent: t(answer ? "answerSent" : "sentTo", to),
		declined: t("notSent"),
		failed: t("couldntSend", why),
	}[state];

	return (
		<p className={styles["posted"]} data-posted={state}>
			{state === "sent" ? <CheckIcon /> : null}
			{line}
		</p>
	);
}
