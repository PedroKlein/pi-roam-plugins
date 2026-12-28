// The script that runs a plan, to read.
import { CodeSnippet, IconButton, Modal } from "@earendil-works/elanor-react";
import { CloseIcon } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import styles from "./plan.module.css";
import { AT_ONCE } from "./slots.ts";
import { useWords } from "./words.ts";

export function SeeScript({ source }: { readonly source: string }): ReactNode {
	const t = useWords();
	const [open, setOpen] = useState(false);

	return (
		<>
			<button
				className={styles["fold"]}
				data-plan-script=""
				onClick={() => {
					setOpen(true);
				}}
				type="button"
			>
				{t("seeScript")}
			</button>
			<Modal.Root onOpenChange={setOpen} open={open}>
				<Modal.Portal>
					<Modal.Backdrop />
					<Modal.Viewport>
						<Modal.Popup className={styles["script"]} data-plan-script-view="">
							<header className={styles["titleLine"]}>
								<Modal.Title>{t("theScript")}</Modal.Title>
								<Modal.Close
									render={
										<IconButton aria-label={t("close")} hierarchy="tertiary">
											<CloseIcon />
										</IconButton>
									}
								/>
							</header>
							<span className={styles["quiet"]}>{t("writtenBy", AT_ONCE)}</span>
							<CodeSnippet className={styles["scriptCode"]}>{source}</CodeSnippet>
							<span className={styles["quiet"]}>{t("readOnly")}</span>
						</Modal.Popup>
					</Modal.Viewport>
				</Modal.Portal>
			</Modal.Root>
		</>
	);
}
