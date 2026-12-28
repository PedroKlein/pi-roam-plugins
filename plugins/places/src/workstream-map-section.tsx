import { Button } from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useLinks, useMessages, ViewAgendaIcon } from "@earendil-works/pi-roam/v1/web";
import { type JSX, type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import { JoinLines } from "./join-lines.tsx";
import { type Join, joinsAt, linkCount, type PlaceNode } from "./joins.ts";
import { LinkMap } from "./link-map.tsx";
import styles from "./places.module.css";
import { Section } from "./section.tsx";
import type { WorkstreamMap } from "./workstream-map.ts";

/** The workstreams below a place as a map, what joins the picked one to others beside it. */
export function WorkstreamMapSection({
	map: { layouts, shown, alone },
	places,
	joins,
	actions,
	onList,
}: {
	readonly map: WorkstreamMap;
	readonly places: readonly PlaceNode[];
	readonly joins: readonly Join[];
	readonly actions: ReactNode;
	readonly onList: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const [picked, setPicked] = useState<string | undefined>(undefined);
	const byId = new Map(places.map((p) => [p.workspace, p]));
	const nameOf = (id: string): string => byId.get(id)?.name ?? "";
	const framed = new Set(layouts.flatMap((l) => l.frames.map((f) => f.id)));
	const countOf = (id: string): number => linkCount(joins.filter((j) => j.from === id || j.to === id));

	const selected =
		picked !== undefined && shown.includes(picked) ? picked : shown.toSorted((a, b) => countOf(b) - countOf(a))[0];

	const between = selected === undefined ? [] : joinsAt(selected, joins).flatMap((o) => o.joins);

	const parentOf = (id: string): string => nameOf(byId.get(id)?.parent ?? "");

	return (
		<Section
			className={styles["wideOnly"]}
			title={t("workstreamMapTitle")}
			actions={
				<>
					<Button hierarchy="tertiary" iconStart={<ViewAgendaIcon />} onClick={onList}>
						{t("list")}
					</Button>
					{actions}
				</>
			}
		>
			<div className={styles["mapped"]}>
				<div>
					<div className={styles["mapFrame"]}>
						{layouts.map((layout) => (
							<LinkMap
								key={[...layout.nodes.keys()].join(" ")}
								layout={layout}
								node={(id) => ({
									title: nameOf(id),
									body: (
										<>
											<strong>{framed.has(id) ? t("ownRepos") : nameOf(id)}</strong>
											<span className={styles["hitDetail"]}>
												{t("repoCount", byId.get(id)?.repos.length ?? 0)}
											</span>
										</>
									),
								})}
								frame={(id) => (
									<>
										<strong>{nameOf(id)}</strong>{" "}
										{parentOf(id) !== "" && (
											<span className={styles["quiet"]}>{t("inPlace", parentOf(id))}</span>
										)}
									</>
								)}
								selected={selected}
								onSelect={setPicked}
							/>
						))}
					</div>
					<p className={styles["foot"]}>{t("workstreamMapNote")}</p>
					{alone.length > 0 && (
						<p className={styles["foot"]}>{t("unconnected", alone.map((p) => p.name).join(", "))}</p>
					)}
				</div>
				{selected !== undefined && (
					<div aria-live="polite" className={styles["picked"]}>
						<div className={styles["pickedHead"]}>
							<h3 className={styles["grow"]}>{nameOf(selected)}</h3>
							<a
								className={styles["open"]}
								href={links.href({ kind: "workspace", workspace: selected as WorkspaceId })}
							>
								{t("openPlace")}
							</a>
						</div>
						<div className={styles["detail"]}>
							{between.length === 0 && <p className={styles["quiet"]}>{t("noWorkstreamConnections")}</p>}
							{between.map((join) => (
								<div key={`${join.from} ${join.to}`} className={styles["joined"]}>
									<div className={styles["quiet"]}>
										{join.from === selected
											? t("connectsTo", nameOf(join.to))
											: t("connectsFrom", nameOf(join.from))}
									</div>
									<JoinLines joins={[join]} />
								</div>
							))}
						</div>
					</div>
				)}
			</div>
		</Section>
	);
}
