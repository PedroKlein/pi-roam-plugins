// The pane when there is no picture to show: no page yet, a closed browser, agent-browser not installed,
// or hidden from Viewers.
import { Button, Text } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { PublicIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { JSX, ReactNode } from "react";
import type { ClosedBrowser, Step } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./pane.module.css";
import { Steps } from "./steps.tsx";
import { Address } from "./toolbar.tsx";

const INSTALL = "npm i -g agent-browser\nagent-browser install";

/** Opens a page in a browser that doesn't run; `error` is why the last try failed. */
interface Opening {
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly onOpen: (url: string) => void;
}

/** No one has opened a page yet. */
export function NoPage({ pending, error, onOpen }: Opening): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<Empty error={error} state="none" text={t("noPageText")} title={t("noPage")}>
			<Address
				disabled={pending}
				label={t("open")}
				onOpen={({ url }) => {
					onOpen(url ?? "");
				}}
				url=""
			/>
		</Empty>
	);
}

/** The browser closed; `closed` says how, and its last page can be opened again. */
export function Closed({
	closed,
	pending,
	error,
	onOpen,
}: Opening & { readonly closed: Static<typeof ClosedBrowser> }): JSX.Element {
	const { t } = useMessages(messages);
	const page = closed.title === "" ? closed.url : closed.title;

	return (
		<Empty error={error} state="closed" text={t("closedText", closed.byAgent, closed.at, page)} title={t("closed")}>
			<Button
				disabled={pending}
				onClick={() => {
					onOpen(closed.url);
				}}
			>
				{t("openAgain", page)}
			</Button>
		</Empty>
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

/** The live page is hidden from this Viewer, who still sees what was done. */
export function Hidden({ steps }: { readonly steps: Static<typeof Step>[] }): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<section className={styles["pane"]} data-browser-hidden="">
			<div className={styles["hidden"]}>
				<PublicIcon />
				{t("hidden")}
			</div>
			<Steps steps={steps} />
		</section>
	);
}

function Empty({
	state,
	title,
	text,
	error,
	children,
}: {
	readonly state: string;
	readonly title: string;
	readonly text: string;
	readonly error?: string | undefined;
	readonly children: ReactNode;
}): JSX.Element {
	return (
		<section className={styles["empty"]} data-browser-empty={state}>
			<strong className={styles["emptyTitle"]}>{title}</strong>
			<Text className={styles["quiet"]}>{text}</Text>
			{children}
			{error === undefined ? null : <Text role="alert">{error}</Text>}
		</section>
	);
}
