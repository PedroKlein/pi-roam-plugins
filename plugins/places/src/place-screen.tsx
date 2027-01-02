import { Button, Heading, Text } from "@earendil-works/elanor-react";
import { type IdOf, idOf, type Static, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	type Held,
	SheetFrame,
	useMessages,
	useSheet,
	useThing,
	useThings,
	useWorkspace,
	WarningIcon,
	type WorkspaceViewProps,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useMemo, useState } from "react";
import {
	ConfigKind,
	IndexKind,
	type MemoryKind,
	type PlaceDetail,
	Profile,
	type ReposKind,
	Workstream,
} from "../contract.ts";
import { messages } from "../messages.ts";
import { ConnectedSection } from "./connected-section.tsx";
import { useGraph } from "./graph.ts";
import { joinsOf } from "./joins.ts";
import { LinksSection } from "./links-section.tsx";
import { MemorySection } from "./memory-section.tsx";
import { useOverlap } from "./overlap.ts";
import { PlaceMenu, Report } from "./place-menu.tsx";
import styles from "./places.module.css";
import { NewWorkstreamButton, PlacesSection } from "./places-section.tsx";
import { MapSection, type OwnerOf, ReposSection, useRepos } from "./repos-section.tsx";
import { SessionGets } from "./session-gets.tsx";
import { StartBox } from "./start-box.tsx";
import { workstreamMap } from "./workstream-map.ts";
import { WorkstreamMapSection } from "./workstream-map-section.tsx";
import { WorkstreamStart } from "./workstream-start.ts";

type Detail = Static<typeof PlaceDetail>;

const NO_READ = [] as const;
const INFO = ["info"] as const;
const CONFIG = ["folder", "report"] as const;

export type IndexHeld = Held<(typeof IndexKind)["contract"]>;
export type ConfigHeld = Held<(typeof ConfigKind)["contract"], typeof CONFIG>;

/** A profile's or workstream's page: a new session's message box, what the place holds, what its sessions get. */
export function PlaceScreen({ workspace }: WorkspaceViewProps): JSX.Element {
	const { t } = useMessages(messages);
	const listed = useThings(workspace, { kind: IndexKind });

	const row = listed.kind === "ready" ? listed.rows.find((each) => idOf(IndexKind, each) !== undefined) : undefined;
	const index = row === undefined ? undefined : idOf(IndexKind, row);
	const saysWho = row?.ticks.includes("people") === true;

	const held = useThing(IndexKind, workspace, index, NO_READ);

	if (held.kind !== "ready") {
		return <Text>{held.kind === "loading" ? "…" : t("noIndex")}</Text>;
	}

	return <PlaceBody key={workspace} workspace={workspace} index={held.held} saysWho={saysWho} />;
}

function PlaceBody({
	workspace,
	index,
	saysWho,
}: {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	/** Whether the person may say who starts sessions here. */
	readonly saysWho: boolean;
}): JSX.Element {
	const { overlap, error } = useOverlap(index);
	const [detail, setDetail] = useState<Detail | undefined>(undefined);
	const read = index.can.read;

	useEffect(() => {
		let live = true;

		if (read !== undefined) {
			void overlap(async (ctx) => read.place({ workspace }, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setDetail(result.value);
				}
			});
		}

		return () => {
			live = false;
		};
	}, [workspace, read, overlap]);

	if (detail === undefined) {
		return error === undefined ? <Text>…</Text> : <ErrorLine text={error} />;
	}

	return <Place workspace={workspace} index={index} detail={detail} saysWho={saysWho} />;
}

function Place({
	workspace,
	index,
	detail,
	saysWho,
}: {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	readonly detail: Detail;
	readonly saysWho: boolean;
}): JSX.Element {
	const [mapped, setMapped] = useState<"repos" | "workstreams" | undefined>(undefined);

	const config = useThing(
		ConfigKind,
		workspace,
		detail.config === "" ? undefined : (detail.config as IdOf<typeof ConfigKind>),
		CONFIG,
	);

	const configHeld = config.kind === "ready" ? config.held : undefined;
	const reposHold = useRepos(workspace, detail.repos === "" ? undefined : (detail.repos as IdOf<typeof ReposKind>));
	const repos = reposHold.kind === "ready" ? reposHold.held : undefined;
	const profile = detail.kind === "profile";
	const places = useGraph(index, repos === undefined ? "" : JSON.stringify(repos.data));
	const joins = useMemo(() => joinsOf(places), [places]);
	const map = useMemo(() => workstreamMap(workspace, places, joins), [workspace, places, joins]);
	const mapsPlaces = mapped === "workstreams" && map.layouts.length > 0;
	const others = places.filter((p) => p.workspace !== workspace);
	const ownerOf: OwnerOf = (repo) => others.find((p) => p.repos.includes(repo));
	const gets = <SessionGets workspace={workspace} index={index} config={configHeld} />;

	const start = (
		<StartBox
			workspace={workspace}
			index={index}
			repos={repos}
			loading={detail.repos !== "" && reposHold.kind === "loading"}
		/>
	);

	const showList = (): void => {
		setMapped(undefined);
	};

	return (
		<div className={styles["screen"]}>
			<div className={styles["page"]}>
				<header className={styles["header"]}>
					<PlaceTitle workspace={workspace} profile={profile} />
					<PlaceMenu workspace={workspace} index={index} config={configHeld} profile={profile} saysWho={saysWho} />
				</header>
				<div className={styles["start"]}>
					{profile ? start : <WorkstreamStart workspace={workspace} start={start} />}
				</div>
				{configHeld !== undefined && <Problems config={configHeld} />}
				{mapped === "repos" && repos !== undefined && (
					<MapSection held={repos} ownerOf={ownerOf} onList={showList} />
				)}
				{mapsPlaces && (
					<WorkstreamMapSection
						map={map}
						places={places}
						joins={joins}
						actions={<NewWorkstreamButton workspace={workspace} />}
						onList={showList}
					/>
				)}
				<div className={styles["columns"]}>
					<div className={styles["column"]}>
						{detail.memory !== "" && (
							<MemorySection workspace={workspace} thing={detail.memory as IdOf<typeof MemoryKind>} />
						)}
						{repos !== undefined && (
							<ConnectedSection workspace={workspace} places={places} joins={joins} held={repos} />
						)}
						<PlacesSection
							workspace={workspace}
							profile={profile}
							places={places}
							mapped={mapsPlaces}
							onMap={
								map.layouts.length === 0
									? undefined
									: () => {
											setMapped("workstreams");
										}
							}
						/>
						{profile && mapsPlaces && gets}
					</div>
					<div className={styles["column"]}>
						{repos !== undefined && (
							<ReposSection
								held={repos}
								mapped={mapped === "repos"}
								onMap={() => {
									setMapped("repos");
								}}
							/>
						)}
						{repos !== undefined && <LinksSection held={repos} />}
						{!(profile && mapsPlaces) && gets}
					</div>
				</div>
			</div>
		</div>
	);
}

function PlaceTitle({
	workspace,
	profile,
}: {
	readonly workspace: WorkspaceId;
	readonly profile: boolean;
}): JSX.Element {
	const { t } = useMessages(messages);
	const own = useWorkspace(workspace, INFO);
	const info = own.kind === "ready" ? own.held.data.info : undefined;
	const above = useWorkspace(info?.parent ?? undefined, INFO);
	const parent = above.kind === "ready" ? above.held.data.info : undefined;
	const kind = profile ? t("profile") : t("workstream");
	const nested = parent?.kind === Profile.name || parent?.kind === Workstream.name;

	return (
		<div className={styles["grow"]}>
			<Heading level={1} size={4}>
				{info?.name}
			</Heading>
			<div className={styles["quiet"]}>{nested ? t("kindIn", kind, parent.name) : kind}</div>
		</div>
	);
}

/** Says that the last apply of `place.json` left something out, and opens what. */
function Problems({ config }: { readonly config: ConfigHeld }): JSX.Element | null {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const count = config.data.report.problems.length;

	if (count === 0) {
		return null;
	}

	return (
		<>
			<Button
				className={styles["problems"]}
				hierarchy="tertiary"
				iconStart={<WarningIcon />}
				onClick={() => {
					sheet.open("problems");
				}}
			>
				{t("problemCount", count)}
			</Button>
			{sheet.isOpen("problems") && (
				<SheetFrame
					title="place.json"
					onClose={() => {
						sheet.close();
					}}
				>
					<Report config={config} />
				</SheetFrame>
			)}
		</>
	);
}
