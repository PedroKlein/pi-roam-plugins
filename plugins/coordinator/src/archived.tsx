// The coordinator's archived threads, below the others: nobody can open one until it is brought back.
import { Button } from "@earendil-works/elanor-react";
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArchiveIcon,
	ErrorLine,
	useAction,
	useArchived,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import type { ReactNode } from "react";
import type { Thread } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";
import { Fold } from "./fold.tsx";
import { whereOf } from "./thread-row.tsx";

export interface Archiving {
	readonly set: ((sessions: readonly SessionId[], archived: boolean) => void) | undefined;
	readonly pending: boolean;
	readonly error: string | undefined;
}

/** Archives sessions right in `place`, or brings them back; `set` is `undefined` for whoever may not. */
export function useArchiving(place: WorkspaceId): Archiving {
	const hold = useWorkspace(place, []);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const move = held?.can.move;

	const set =
		move === undefined
			? undefined
			: (sessions: readonly SessionId[], archived: boolean): void =>
					void action.run(async (ctx) => {
						for (const workspace of sessions) {
							await move.archiveWorkspace({ workspace, archived }, ctx);
						}
					});

	return { set, pending: action.pending, error: action.error };
}

export function Archived({
	place,
	threads,
}: {
	readonly place: WorkspaceId;
	readonly threads: readonly Thread[];
}): ReactNode {
	const { t } = useMessages(messages);
	const archived = useArchived(place);
	const more = useAction();
	const archiving = useArchiving(place);

	if (archived.kind !== "ready") {
		return null;
	}

	const rows = archived.rows.flatMap(({ workspace, name, archivedAt }) => {
		const session = sessionOf(workspace);
		const thread = threads.find((each) => each.session === session);

		return thread === undefined ? [] : [{ session, name, archivedAt, thread }];
	});

	if (rows.length === 0 && !archived.moreAfter) {
		return null;
	}

	return (
		<Fold count={`${String(rows.length)}${archived.moreAfter ? "+" : ""}`} id="archived" title={t("archived")}>
			{rows.map(({ session, name, archivedAt, thread }) => (
				<div className={styles["item"]} data-archived={session} key={session}>
					<div className={styles["row"]}>
						<span className={styles["mark"]}>
							<ArchiveIcon />
						</span>
						<span className={styles["words"]}>
							<span className={styles["name"]}>{name}</span>
							<span className={styles["line"]}>{whereOf(thread)}</span>
						</span>
						<TimeAgo at={archivedAt} className={styles["time"]} />
						{archiving.set === undefined ? null : (
							<Button
								density="compact"
								disabled={archiving.pending}
								hierarchy="tertiary"
								onClick={() => archiving.set?.([session], false)}
							>
								{t("bringBack")}
							</Button>
						)}
					</div>
				</div>
			))}
			{archived.moreAfter ? (
				<Button density="compact" hierarchy="tertiary" onClick={() => void more.run(archived.more)}>
					{t("showMore")}
				</Button>
			) : null}
			<ErrorLine text={archiving.error ?? more.error} />
		</Fold>
	);
}
