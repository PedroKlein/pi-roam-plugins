// A group of threads that can be folded away, and stays so in this browser.
import { ChevronRightIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";
import type { ThreadRow } from "./threads.ts";

interface FoldProps {
	readonly id: "done" | "archived";
	readonly title: string;
	readonly count: string;
	/** What the folded group says beside its count. */
	readonly hint?: string | undefined;
	readonly action?: ReactNode;
	readonly children: ReactNode;
}

export function Fold({ id, title, count, hint, action, children }: FoldProps): ReactNode {
	const key = `pedroklein.coordinator.fold.${id}`;
	const [open, setOpen] = useState(() => (localStorage.getItem(key) ?? String(id === "done")) === "true");

	return (
		<section data-group={id}>
			<div className={styles["foldHead"]}>
				<h3>
					<button
						aria-expanded={open}
						className={styles["toggle"]}
						onClick={() => {
							localStorage.setItem(key, String(!open));
							setOpen(!open);
						}}
						type="button"
					>
						<ChevronRightIcon />
						{title} <span className={styles["quiet"]}>{count}</span>
						{open || hint === undefined ? null : <span className={styles["quiet"]}>{hint}</span>}
					</button>
				</h3>
				{action}
			</div>
			{open ? children : null}
		</section>
	);
}

/** The threads that are done; folded it still says how many answers this person hasn't read. */
export function DoneFold({
	rows,
	...fold
}: {
	readonly rows: readonly ThreadRow[];
	readonly action?: ReactNode;
	readonly children: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const unread = rows.filter(({ mark }) => mark === "unread").length;

	return (
		<Fold
			count={String(rows.length)}
			hint={unread === 0 ? undefined : t("unread", unread)}
			id="done"
			title={t("done")}
			{...fold}
		/>
	);
}
