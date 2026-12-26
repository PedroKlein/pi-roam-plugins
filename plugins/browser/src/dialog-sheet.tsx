// The dialog that blocks the page, drawn over it: the picture the browser sends never shows it.
import { Button, Input } from "@earendil-works/elanor-react";
import type { Static } from "@earendil-works/pi-roam/v1";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import type { PageDialog } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./pane.module.css";

/** The page's `dialog`, to answer without taking control. */
export function DialogSheet({
	dialog,
	url,
	pending,
	onAnswer,
}: {
	readonly dialog: Static<typeof PageDialog>;
	readonly url: string | undefined;
	readonly pending: boolean;
	readonly onAnswer: (answer: { accept: boolean; text?: string }) => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const [text, setText] = useState(dialog.value);
	const prompts = dialog.kind === "prompt";

	return (
		<div className={styles["veil"]} data-browser-dialog="">
			<form
				aria-label={dialog.message}
				className={styles["sheet"]}
				onSubmit={(event) => {
					event.preventDefault();
					onAnswer({ accept: true, ...(prompts ? { text } : {}) });
				}}
			>
				<span className={styles["quiet"]}>{t("asks", hostOf(url) ?? t("thePage"))}</span>
				<span className={styles["question"]}>{dialog.message}</span>
				{prompts ? <Input aria-label={t("dialogAnswer")} onValueChange={setText} value={text} /> : null}
				<div className={styles["answers"]}>
					<Button
						className={styles["plain"]}
						density="compact"
						disabled={pending}
						hierarchy="secondary"
						onClick={() => {
							onAnswer({ accept: false });
						}}
						type="button"
					>
						{t("dialogCancel")}
					</Button>
					<Button density="compact" disabled={pending} type="submit">
						{t("dialogOk")}
					</Button>
				</div>
			</form>
		</div>
	);
}

function hostOf(url: string | undefined): string | undefined {
	const host = URL.parse(url ?? "")?.host;

	return host === "" ? undefined : host;
}
