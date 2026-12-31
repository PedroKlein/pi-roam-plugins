// The threads beside the coordinator's chat: by what they need, with their questions answered in place.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { RequestView, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	ErrorLine,
	Menu,
	MoreHorizIcon,
	plugin,
	RequestCard,
	useAction,
	useLinks,
	useMessages,
	usePopup,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import type { SidePartProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { coordinatorPlugin } from "../plugin.ts";
import styles from "./coordinator.module.css";
import { Row, whereOf } from "./thread-row.tsx";
import { type DeskHeld, GROUPS, type Group, type ThreadRow, useDesk, useThreads } from "./threads.ts";

const INFO = ["info"] as const;
const DONE_FOLDED = "pedroklein.coordinator.done-folded";

/** The threads' tab. */
export const ThreadsPane = plugin(coordinatorPlugin.name).sidePart<undefined>("threads");

export function ThreadsTab({ session }: SidePartProps<undefined>): ReactNode {
	const desk = useDesk(session);
	const own = useWorkspace(session as WorkspaceId, INFO);
	const place = own.kind === "ready" ? own.held.data.info.parent : undefined;

	return desk === undefined || place === undefined || place === null ? null : <Groups desk={desk} place={place} />;
}

function Groups({ desk, place }: { readonly desk: DeskHeld; readonly place: WorkspaceId }): ReactNode {
	const { t } = useMessages(messages);
	const threads = useThreads(place, desk.data.threads);
	const [folded, setFolded] = useState(() => localStorage.getItem(DONE_FOLDED) !== null);

	if (threads === undefined) {
		return null;
	}

	return (
		<div className={styles["pane"]} data-threads="">
			{desk.data.threads.length === 0 ? (
				<div className={styles["empty"]}>
					<h3>{t("noThreads")}</h3>
					<p>{t("noThreadsText")}</p>
				</div>
			) : null}
			{GROUPS.map((group) => {
				const rows = threads.get(group) ?? [];

				return rows.length === 0 ? null : (
					<section data-group={group} key={group}>
						<h3>
							{group === "done" ? (
								<DoneToggle onFold={setFolded} folded={folded} rows={rows} />
							) : (
								<>
									{t(group)} <span className={styles["quiet"]}>{rows.length}</span>
								</>
							)}
						</h3>
						{group === "done" && folded
							? null
							: rows.map((row) => <Item desk={desk} group={group} key={row.session} row={row} />)}
					</section>
				);
			})}
		</div>
	);
}

function DoneToggle({
	rows,
	folded,
	onFold,
}: {
	readonly rows: readonly ThreadRow[];
	readonly folded: boolean;
	readonly onFold: (folded: boolean) => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const unread = rows.filter(({ mark }) => mark === "unread").length;

	return (
		<button
			aria-expanded={!folded}
			className={styles["toggle"]}
			onClick={() => {
				if (folded) {
					localStorage.removeItem(DONE_FOLDED);
				} else {
					localStorage.setItem(DONE_FOLDED, "true");
				}

				onFold(!folded);
			}}
			type="button"
		>
			<ChevronRightIcon />
			{t("done")} <span className={styles["quiet"]}>{rows.length}</span>
			{folded && unread > 0 ? <span className={styles["quiet"]}>{t("unread", unread)}</span> : null}
		</button>
	);
}

function Item({
	desk,
	row,
	group,
}: {
	readonly desk: DeskHeld;
	readonly row: ThreadRow;
	readonly group: Group;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(desk);
	const manage = desk.can.manage;
	const { session } = row;
	const reports = row.thread !== undefined;

	return (
		<div className={styles["item"]}>
			<div className={styles["itemRow"]}>
				<Row
					end={reports ? undefined : null}
					group={group}
					line={reports ? <StateLine row={row} /> : t("notReporting")}
					row={row}
				/>
				{manage === undefined || reports ? null : (
					<Button
						density="compact"
						hierarchy="secondary"
						onClick={() => void action.run(async (ctx) => manage.follow({ session }, ctx))}
						pending={action.pending}
					>
						{t("letReport")}
					</Button>
				)}
				{manage !== undefined && row.thread?.started === false ? (
					<More name={row.name} onStop={() => void action.run(async (ctx) => manage.unfollow({ session }, ctx))} />
				) : null}
			</div>
			<ErrorLine text={action.error} />
			{reports
				? row.requests.map((request) => <Asked key={request.request} request={request} session={session} />)
				: null}
		</div>
	);
}

function StateLine({ row }: { readonly row: ThreadRow }): ReactNode {
	const { t } = useMessages(messages);
	const where = whereOf(row);
	const run = row.status.summary?.["run"];

	return run === "failed" || run === "stopped" ? `${t(run)}. ${where}` : where;
}

function More({ name, onStop }: { readonly name: string; readonly onStop: () => void }): ReactNode {
	const { t } = useMessages(messages);
	const popup = usePopup();

	return (
		<Menu.Root popup={popup}>
			<Menu.Trigger
				render={
					<IconButton aria-label={t("moreOf", name)} density="compact" hierarchy="tertiary">
						<MoreHorizIcon />
					</IconButton>
				}
			/>
			<Menu.Portal>
				<Menu.Positioner align="end" sideOffset={4}>
					<Menu.Popup>
						<Menu.Item onClick={onStop}>{t("stopReport")}</Menu.Item>
					</Menu.Popup>
				</Menu.Positioner>
			</Menu.Portal>
		</Menu.Root>
	);
}

/** A question with its form; one the transcript doesn't show yet is answered in the thread. */
function Asked({ request, session }: { readonly request: RequestView; readonly session: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const from = request.conversation;

	return (
		<div className={styles["asked"]} data-asked={request.request}>
			{from?.entry === undefined ? (
				<a href={links.href({ kind: "workspace", workspace: session })}>{t("openToAnswer")}</a>
			) : (
				<RequestCard
					at={{ session: from.session, conversation: from.key, entry: from.entry }}
					request={request.request}
				/>
			)}
		</div>
	);
}
