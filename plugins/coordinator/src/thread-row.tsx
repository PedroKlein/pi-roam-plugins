// One thread as a row: its state, its name, a line about it, and when it was last active.
import { LockIcon, TaskAltIcon, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import { reasonOf, SessionMark, TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";
import type { Group, ThreadRow } from "./threads.ts";

/** The row; `line` is what it says under the name, `end` replaces the time. */
export function Row({
	row,
	group,
	line,
	end,
}: {
	readonly row: ThreadRow;
	readonly group: Group;
	readonly line: ReactNode;
	readonly end?: ReactNode;
}): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();

	return (
		<a
			className={styles["row"]}
			data-thread={row.session}
			data-unread={row.mark === "unread" ? "" : undefined}
			href={links.href({ kind: "workspace", workspace: row.session })}
		>
			<span className={styles["mark"]}>
				<Mark group={group} row={row} />
			</span>
			<span className={styles["words"]}>
				<span className={styles["name"]}>
					{row.name}
					{row.hidden ? <LockIcon aria-label={t("private")} role="img" /> : null}
				</span>
				<span className={styles["line"]}>{line}</span>
			</span>
			{end !== undefined ? (
				end
			) : (
				<TimeAgo at={row.touchedAt as Parameters<typeof TimeAgo>[0]["at"]} className={styles["time"]} />
			)}
		</a>
	);
}

function Mark({ row, group }: { readonly row: ThreadRow; readonly group: Group }): ReactNode {
	const { t } = useMessages(messages);

	if (group === "waiting") {
		return <span aria-label={t("waiting")} className={styles["needsYou"]} role="img" />;
	}

	if (row.mark === "working") {
		return (
			<span aria-label={t("working")} role="img">
				<WorkingMark working />
			</span>
		);
	}

	if (row.mark === "idle" && group === "done") {
		return <TaskAltIcon aria-label={t("done")} role="img" />;
	}

	return <SessionMark reason={reasonOf(row.status)} status={row.mark} />;
}

/** "storefront, fix/dates" for a thread on a repo, else the first line of its task. */
export function whereOf({ thread }: ThreadRow): string {
	if (thread === undefined) {
		return "";
	}

	return thread.repo === "" ? thread.task : `${thread.repo.split("/").at(-1) ?? ""}, ${thread.branch}`;
}
