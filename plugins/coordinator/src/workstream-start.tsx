// A Workstream's coordinator on the page of the Places plugin: a switch in its message box, and its threads below. Roam
// only connects an exact copy of that plugin's own declaration.

import { SegmentedControl } from "@earendil-works/elanor-react";
import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ArchiveIcon, plugin, useLinks, useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	AttachDrop,
	Composer,
	type ComposerHandle,
	type ComposerProps,
	TranscriptColumn,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, type ReactNode, useContext, useMemo, useRef, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./coordinator.module.css";
import { DoneFold } from "./fold.tsx";
import { CoordinatorIcon } from "./icons.tsx";
import { useMakeCoordinator } from "./make-coordinator.ts";
import { type Found, usePlaceCoordinator } from "./place-coordinator.ts";
import { Line, Row } from "./thread-row.tsx";
import { GROUPS, useDesk, useThreads } from "./threads.ts";

interface StartProps {
	readonly workspace: WorkspaceId;
	/** The page's own message box, which starts a session. */
	readonly start: ReactNode;
}

/** Around a Workstream's message box. */
export const PlaceStart = plugin("pedroklein.places").component<StartProps>("workstream-start");

type To = "session" | "coordinator";

const Switch = createContext<{ readonly to: To; readonly change: (to: To) => void } | undefined>(undefined);

export function WorkstreamStart({ workspace, start }: StartProps): ReactNode {
	const found = usePlaceCoordinator(workspace);
	const make = useMakeCoordinator(workspace);
	const own = found?.isArchived === false ? found.session : undefined;
	const archived = found?.isArchived === true ? found : undefined;
	const [picked, setPicked] = useState<To | undefined>(undefined);

	const isOffered =
		own !== undefined ||
		(archived === undefined ? found === null && make !== undefined : archived.bringBack !== undefined);

	const to = picked ?? (own === undefined && archived === undefined ? "session" : "coordinator");
	const value = useMemo(() => (isOffered ? { to, change: setPicked } : undefined), [isOffered, to]);

	return (
		<Switch value={value}>
			{isOffered && to === "coordinator" ? (
				<Message archived={archived} coordinator={own} make={make} place={workspace} />
			) : (
				start
			)}
			{own === undefined ? null : <Threads coordinator={own} place={workspace} />}
		</Switch>
	);
}

/** Beside Send: who gets the message. Nothing in every other message box. */
export function SendTo(): ReactNode {
	const { t } = useMessages(messages);
	const at = useContext(Switch);

	if (at === undefined) {
		return null;
	}

	const { to, change } = at;

	return (
		<SegmentedControl.Root<To>
			aria-label={t("sendTo")}
			data-send-to={to}
			density="compact"
			onValueChange={([next]) => {
				if (next !== undefined) {
					change(next);
				}
			}}
			value={[to]}
		>
			<SegmentedControl.Item value="session">{t("newSession")}</SegmentedControl.Item>
			<SegmentedControl.Item value="coordinator">{t("coordinator")}</SegmentedControl.Item>
		</SegmentedControl.Root>
	);
}

function Message({
	place,
	coordinator,
	archived,
	make,
}: {
	readonly place: WorkspaceId;
	readonly coordinator: SessionId | undefined;
	readonly archived: Found | undefined;
	readonly make: ReturnType<typeof useMakeCoordinator>;
}): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const composer = useRef<ComposerHandle>(null);
	const where = useMemo(() => ({ workspace: place }), [place]);

	const send: ComposerProps["send"] = async (_parts, _how, context, handOver) => {
		await archived?.bringBack?.(context);
		const session = coordinator ?? archived?.session ?? (await make?.({ name: t("coordinator") }, context));

		if (session === undefined) {
			throw new Error(t("cantMake"));
		}

		handOver?.(session);
		links.open({ kind: "workspace", workspace: session });
	};

	return (
		<div className={styles["box"]}>
			<AttachDrop to={composer}>
				<TranscriptColumn>
					<div className={styles["start"]}>
						<Composer
							draft={`start/${place}`}
							placeholder={t("messagePlaceholder")}
							ref={composer}
							send={send}
							where={where}
						/>
						{archived === undefined ? null : (
							<p className={styles["note"]} data-archived-coordinator="">
								<ArchiveIcon /> {t("archivedNote")}
							</p>
						)}
					</div>
				</TranscriptColumn>
			</AttachDrop>
		</div>
	);
}

function Threads({ place, coordinator }: { readonly place: WorkspaceId; readonly coordinator: SessionId }): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const desk = useDesk(coordinator);
	const threads = useThreads(place, desk?.data.threads ?? NONE);

	const done = threads?.get("done") ?? [];

	const shown = GROUPS.filter((group) => group !== "others" && group !== "done").flatMap((group) =>
		(threads?.get(group) ?? []).map((row) => ({ group, row })),
	);

	return (
		<section className={styles["threads"]} data-place-threads="">
			<div className={styles["head"]}>
				<h2>{t("threads")}</h2>
				<a className={styles["open"]} href={links.href({ kind: "workspace", workspace: coordinator })}>
					<CoordinatorIcon /> {t("openCoordinator")}
				</a>
			</div>
			<div className={styles["list"]} hidden={shown.length === 0}>
				{shown.map(({ group, row }) => (
					<Row
						end={row.requests.length > 0 ? <span className={styles["answer"]}>{t("answer")}</span> : undefined}
						group={group}
						key={row.session}
						line={<Line row={row} />}
						row={row}
					/>
				))}
			</div>
			{done.length === 0 ? null : (
				<DoneFold rows={done}>
					<div className={styles["list"]}>
						{done.map((row) => (
							<Row group="done" key={row.session} line={<Line row={row} />} row={row} />
						))}
					</div>
				</DoneFold>
			)}
			{desk !== undefined && shown.length + done.length === 0 ? (
				<p className={styles["quiet"]}>{t("noThreads")}</p>
			) : null}
		</section>
	);
}

const NONE = [] as const;
