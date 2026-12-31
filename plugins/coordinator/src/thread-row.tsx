// One thread as a row: its state, its name, a line about it, and when it was last active.
import {
	LockIcon,
	StopCircleIcon,
	TaskAltIcon,
	useLinks,
	useMessages,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { reasonOf, SessionMark, TimeAgo, useFailureWords } from "@earendil-works/pi-roam/v1/web/sessions";
import { WorkingMark } from "@earendil-works/pi-roam/v1/web/transcript";
import type { ReactNode } from "react";
import type { Thread } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";
import { endOf, type Group, type ThreadRow } from "./threads.ts";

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

	if (row.requests.length > 0) {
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

	if (group === "attention") {
		return endOf(row.status) === "failed" ? (
			<WarningIcon aria-label={t("failed")} className={styles["failed"]} role="img" />
		) : (
			<StopCircleIcon aria-label={t("stopped")} role="img" />
		);
	}

	return <SessionMark reason={reasonOf(row.status)} status={row.mark} />;
}

/** What a thread asks or why it ended without an answer, else where it works. */
export function Line({ row }: { readonly row: ThreadRow }): ReactNode {
	const { t } = useMessages(messages);
	const { thread, status, requests, mark } = row;
	const reason = reasonOf(status);
	const why = useFailureWords(reason === undefined ? undefined : { reason });
	const end = mark === "working" ? undefined : endOf(status);

	if (requests[0] !== undefined) {
		return t("asks", requests[0].description);
	}

	if (end === "failed" && why !== undefined) {
		return t("failedWhy", why);
	}

	const where = thread === undefined ? "" : whereOf(thread);

	return end === undefined ? where : `${t(end)}. ${where}`;
}

/** "storefront, fix/dates" for a thread on a repo, else the first line of its task. */
export const whereOf = ({ repo, branch, task }: Thread): string =>
	repo === "" ? task : `${repo.split("/").at(-1) ?? ""}, ${branch}`;
