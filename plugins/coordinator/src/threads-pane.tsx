// The threads beside the coordinator's chat: by what they need, with their questions answered in place.
import { Button, IconButton } from "@earendil-works/elanor-react";
import type { RequestView, SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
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
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { coordinatorPlugin } from "../plugin.ts";
import { Archived, type Archiving, useArchiving } from "./archived.tsx";
import styles from "./coordinator.module.css";
import { DoneFold } from "./fold.tsx";
import { Second } from "./second.tsx";
import { Line, Row } from "./thread-row.tsx";
import { type DeskHeld, GROUPS, type Group, type ThreadRow, useDesk, useThreads } from "./threads.ts";

const INFO = ["info"] as const;

/** The threads' tab. */
export const ThreadsPane = plugin(coordinatorPlugin.name).sidePart<undefined>("threads");

export function ThreadsTab({ session }: SidePartProps<undefined>): ReactNode {
	const desk = useDesk(session);
	const own = useWorkspace(session as WorkspaceId, INFO);
	const place = own.kind === "ready" ? own.held.data.info.parent : undefined;

	return desk === undefined || place === undefined || place === null ? null : (
		<Groups coordinator={session} desk={desk} place={place} />
	);
}

function Groups({
	desk,
	place,
	coordinator,
}: {
	readonly desk: DeskHeld;
	readonly place: WorkspaceId;
	readonly coordinator: SessionId;
}): ReactNode {
	const { t } = useMessages(messages);
	const threads = useThreads(place, desk.data.threads);
	const archiving = useArchiving(place);

	if (threads === undefined) {
		return null;
	}

	return (
		<div className={styles["pane"]} data-threads="">
			<Second place={place} session={coordinator} />
			{desk.data.threads.length === 0 ? (
				<div className={styles["empty"]}>
					<h3>{t("noThreads")}</h3>
					<p>{t("noThreadsText")}</p>
				</div>
			) : null}
			{GROUPS.map((group) => {
				const rows = threads.get(group) ?? [];

				if (rows.length === 0) {
					return null;
				}

				const items = rows.map((row) => (
					<Item archive={archiving.set} desk={desk} group={group} key={row.session} row={row} />
				));

				return group === "done" ? (
					<DoneFold
						action={
							archiving.set === undefined ? null : (
								<Button
									density="compact"
									hierarchy="tertiary"
									onClick={() => {
										archiving.set?.(
											rows.map(({ session }) => session),
											true,
										);
									}}
									pending={archiving.pending}
								>
									{t("archiveAll")}
								</Button>
							)
						}
						key={group}
						rows={rows}
					>
						{items}
					</DoneFold>
				) : (
					<section data-group={group} key={group}>
						<h3>
							{t(group)} <span className={styles["quiet"]}>{rows.length}</span>
						</h3>
						{items}
					</section>
				);
			})}
			<ErrorLine text={archiving.error} />
			<Archived place={place} threads={desk.data.threads} />
		</div>
	);
}

type Archive = Archiving["set"];

function Item({
	desk,
	row,
	group,
	archive,
}: {
	readonly archive: Archive;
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
					line={reports ? <Line row={row} /> : t("notReporting")}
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
				<More
					name={row.name}
					onArchive={
						archive !== undefined && (group === "done" || (group === "attention" && row.requests.length === 0))
							? () => {
									archive([session], true);
								}
							: undefined
					}
					onStop={
						manage !== undefined && row.thread?.started === false
							? () => void action.run(async (ctx) => manage.unfollow({ session }, ctx))
							: undefined
					}
				/>
			</div>
			<ErrorLine text={action.error} />
			{reports
				? row.requests.map((request) => <Asked key={request.request} request={request} session={session} />)
				: null}
		</div>
	);
}

function More({
	name,
	onArchive,
	onStop,
}: {
	readonly name: string;
	readonly onArchive: (() => void) | undefined;
	readonly onStop: (() => void) | undefined;
}): ReactNode {
	const { t } = useMessages(messages);
	const popup = usePopup();

	if (onArchive === undefined && onStop === undefined) {
		return null;
	}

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
						{onArchive === undefined ? null : <Menu.Item onClick={onArchive}>{t("archive")}</Menu.Item>}
						{onStop === undefined ? null : <Menu.Item onClick={onStop}>{t("stopReport")}</Menu.Item>}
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
