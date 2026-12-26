// The pane when there is no picture to show: no page yet, a closed browser, agent-browser not installed.
import { Button, Text } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { JSX, ReactNode } from "react";
import { messages } from "../messages.ts";
import type { LivePage } from "./live-view.ts";
import styles from "./pane.module.css";

const INSTALL = "npm i -g agent-browser\nagent-browser install";

/** No agent has opened a page yet. */
export function NoPage(): JSX.Element {
	const { t } = useMessages(messages);

	return <Empty state="none" text={t("noPageText")} title={t("noPage")} />;
}

/** The browser closed; `page` was the last one open. */
export function Closed({ page }: { readonly page: LivePage }): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<Empty state="closed" text={t("closedText", page.title === "" ? page.url : page.title)} title={t("closed")} />
	);
}

/** agent-browser isn't on the device: how to install it. */
export function NotInstalled({ onCheck }: { readonly onCheck: () => void }): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<Empty state="missing" text={t("notInstalledText")} title={t("notInstalled")}>
			<pre className={styles["command"]}>{INSTALL}</pre>
			<Button onClick={onCheck}>{t("checkAgain")}</Button>
		</Empty>
	);
}

function Empty({
	state,
	title,
	text,
	children,
}: {
	readonly state: string;
	readonly title: string;
	readonly text: string;
	readonly children?: ReactNode;
}): JSX.Element {
	return (
		<section className={styles["empty"]} data-browser-empty={state}>
			<strong className={styles["emptyTitle"]}>{title}</strong>
			<Text className={styles["quiet"]}>{text}</Text>
			{children}
		</section>
	);
}
