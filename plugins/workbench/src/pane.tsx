// The Workbench beside the chat: one section for each thing to look at before a plugin goes out.
import { type SessionId, sessionOf, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { ErrorLine, type ThingViewProps, useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { FileLinks } from "@earendil-works/pi-roam/v1/web/files";
import type { ReactNode } from "react";
import { type BenchId, type BenchKind, PluginsView, TestPiView } from "../contract.ts";
import { type BENCH_READ, type HeldBench, useActs } from "./acts.ts";
import { AgentsSection } from "./agents-section.tsx";
import { PageSection } from "./page-section.tsx";
import { Mark } from "./parts.tsx";
import { ShipSection } from "./ship-section.tsx";
import { SECTIONS, type Section, showSection, useSection } from "./shown.ts";
import { standingOf } from "./standing.ts";
import { TrySection } from "./try-section.tsx";
import { UpdateSection } from "./update-section.tsx";
import { useWords } from "./words.ts";
import styles from "./workbench.module.css";

type ViewProps = ThingViewProps<typeof BenchKind, typeof BENCH_READ>;

export function WorkbenchPane({ workspace, thing, held }: ViewProps): ReactNode {
	const place = useWorkspace(workspace, ["info"]);

	return place.kind === "ready" && place.held.data.info.kind === SessionWorkspace.name ? (
		<InSession bench={thing} held={held} session={sessionOf(workspace)} workspace={workspace} />
	) : null;
}

interface InSessionProps {
	readonly bench: BenchId;
	readonly held: HeldBench;
	readonly session: SessionId;
	readonly workspace: WorkspaceId;
}

function InSession({ bench, held, session, workspace }: InSessionProps): ReactNode {
	const t = useWords();
	const acts = useActs(session, held);
	const links = useLinks();
	const section = useSection(bench);
	const { runs, title: name } = held.data;
	const props = { bench, held, acts };
	const target = { kind: "thing", workspace, thing: bench } as const;
	const hrefOf = (view: typeof TestPiView | typeof PluginsView) => links.href(target, { kind: "view", view });

	const toneOf = (each: Section) => (each === "page" ? undefined : standingOf(each, runs, name, t)?.tone);

	return (
		<div className={styles["pane"]} data-workbench={bench}>
			<nav aria-label={t("sections")} className={styles["nav"]}>
				<div className={styles["tabs"]}>
					{SECTIONS.map((each) => {
						const tone = toneOf(each);

						return (
							<button
								aria-pressed={each === section}
								data-workbench-section={each}
								key={each}
								onClick={() => {
									showSection(bench, each);
								}}
								type="button"
							>
								{t(each)}
								{tone === undefined ? null : <Mark tone={tone} />}
							</button>
						);
					})}
				</div>
			</nav>
			<FileLinks session={session}>
				{section === "try" ? <TrySection {...props} /> : null}
				{section === "update" ? <UpdateSection {...props} /> : null}
				{section === "agents" ? <AgentsSection {...props} /> : null}
				{section === "ship" ? (
					<ShipSection
						{...props}
						allPlugins={
							<a className={styles["link"]} href={hrefOf(PluginsView)}>
								{t("tryNewRoam")}
							</a>
						}
					/>
				) : null}
				{section === "page" ? (
					<PageSection
						{...props}
						large={
							<a className={styles["link"]} href={hrefOf(TestPiView)}>
								{t("large")}
							</a>
						}
					/>
				) : null}
			</FileLinks>
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
		</div>
	);
}

/** The test Pi in full size. */
export function TestPiPage({ workspace, thing, held }: ViewProps): ReactNode {
	const acts = useActs(sessionOf(workspace), held, true);

	return (
		<div className={styles["testPiPage"]}>
			<PageSection acts={acts} bench={thing} held={held} />
			{acts.error === undefined ? null : <ErrorLine text={acts.error} />}
		</div>
	);
}
