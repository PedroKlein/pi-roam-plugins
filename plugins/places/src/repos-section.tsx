import { Button, IconButton } from "@earendil-works/elanor-react";
import type { IdOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ChevronRightIcon,
	CloseIcon,
	ErrorLine,
	type Held,
	LanIcon,
	useAction,
	useMessages,
	useSheet,
	useThing,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { ReposKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { AddRepoSheet } from "./add-repo.tsx";
import { type Link, linksOf, type Reference, repoWords, shownRepos } from "./connections.ts";
import styles from "./places.module.css";
import { RepoMap } from "./repo-map.tsx";
import { Section } from "./section.tsx";

const READ = ["repos", "references", "connections"] as const;

export type ReposHeld = Held<(typeof ReposKind)["contract"], typeof READ>;

/** The repos hold of a workstream (`undefined` while it loads). */
export function useRepos(workspace: WorkspaceId, thing: IdOf<typeof ReposKind> | undefined): ReposHeld | undefined {
	const hold = useThing(ReposKind, workspace, thing, READ);

	return hold.kind === "ready" ? hold.held : undefined;
}

/** The repos as a list, each opening to its connections. */
export function ReposSection({
	held,
	mapped,
	onMap,
}: {
	readonly held: ReposHeld;
	readonly mapped: boolean;
	readonly onMap: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const { repos, references, connections } = held.data;
	const shown = shownRepos(repos, references, connections);

	return (
		<Section
			className={mapped ? styles["narrowOnly"] : undefined}
			title={t("repos")}
			actions={
				<>
					{connections.length > 0 && (
						<Button className={styles["wideOnly"]} hierarchy="tertiary" iconStart={<LanIcon />} onClick={onMap}>
							{t("map")}
						</Button>
					)}
					<AddRepoButton held={held} />
				</>
			}
		>
			{shown.length === 0 ? (
				<p className={styles["empty"]}>{t("noRepos")}</p>
			) : (
				<ul className={styles["list"]}>
					{shown.map((repo) => (
						<RepoRow key={repo} held={held} repo={repo} />
					))}
				</ul>
			)}
		</Section>
	);
}

/** The repos as a map, the picked one's connections beside it. */
export function MapSection({ held, onList }: { readonly held: ReposHeld; readonly onList: () => void }): JSX.Element {
	const { t } = useMessages(messages);
	const { repos, references, connections } = held.data;
	const shown = shownRepos(repos, references, connections);
	const [picked, setPicked] = useState<string | undefined>(undefined);

	const selected =
		picked !== undefined && shown.includes(picked)
			? picked
			: shown.toSorted((a, b) => linksOf(b, connections).length - linksOf(a, connections).length)[0];

	return (
		<Section
			className={styles["wideOnly"]}
			title={t("mapTitle")}
			actions={
				<>
					<Button hierarchy="tertiary" iconStart={<ViewAgendaIcon />} onClick={onList}>
						{t("list")}
					</Button>
					<AddRepoButton held={held} />
				</>
			}
		>
			<div className={styles["mapped"]}>
				<RepoMap repos={shown} connections={connections} selected={selected} onSelect={setPicked} />
				{selected !== undefined && (
					<div aria-live="polite" className={styles["picked"]}>
						<h3>{repoWords(selected).name}</h3>
						<RepoDetail key={selected} held={held} repo={selected} />
					</div>
				)}
			</div>
		</Section>
	);
}

function AddRepoButton({ held }: { readonly held: ReposHeld }): JSX.Element | null {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const find = held.can.find;

	if (find === undefined) {
		return null;
	}

	return (
		<>
			<Button
				hierarchy="tertiary"
				iconStart={<AddIcon />}
				onClick={() => {
					sheet.open("add");
				}}
			>
				{t("add")}
			</Button>
			{sheet.isOpen("add") && (
				<AddRepoSheet
					find={find}
					held={held}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</>
	);
}

function RepoRow({ held, repo }: { readonly held: ReposHeld; readonly repo: string }): JSX.Element {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);
	const { repos, connections } = held.data;
	const { name, owner } = repoWords(repo);
	const count = linksOf(repo, connections).length;

	const notes = [
		...(repos.includes(repo) ? [] : [t("toRead")]),
		...(count === 0 ? [] : [t("connectionCount", count)]),
	];

	return (
		<li>
			<button
				aria-expanded={open}
				className={styles["row"]}
				type="button"
				onClick={() => {
					setOpen(!open);
				}}
			>
				<span className={styles["grow"]}>
					<strong>{name}</strong> <span className={styles["quiet"]}>{owner}</span>
				</span>
				<span className={styles["quiet"]}>{notes.join(", ")}</span>
				<ChevronRightIcon className={styles["chevron"]} />
			</button>
			{open && <RepoDetail held={held} repo={repo} />}
		</li>
	);
}

/** What `repo` connects to and why, each connection removable, and the repo's own removal. */
function RepoDetail({ held, repo }: { readonly held: ReposHeld; readonly repo: string }): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const edit = held.can.edit;
	const { repos, references, connections } = held.data;
	const links = linksOf(repo, connections);
	const reference: Reference | undefined = references.find((r) => r.repo === repo);
	const listed = repos.includes(repo);

	const remove = async (): Promise<void> => {
		await action.run(async (ctx) => {
			if (listed) {
				await edit?.remove({ repo }, ctx);
			}

			if (reference !== undefined) {
				await edit?.unrefer({ repo }, ctx);
			}
		});
	};

	return (
		<div className={styles["detail"]}>
			{reference !== undefined && reference.reason !== "" && <p className={styles["quiet"]}>{reference.reason}</p>}
			{links.length === 0 && <p className={styles["quiet"]}>{t("noConnections")}</p>}
			{links.map((link) => (
				<LinkLine
					key={`${link.connection.from} ${link.connection.kind} ${link.connection.to}`}
					link={link}
					onRemove={
						edit === undefined
							? undefined
							: () => {
									const { from, to, kind } = link.connection;
									void action.run(async (ctx) => edit.disconnect({ from, to, kind }, ctx));
								}
					}
				/>
			))}
			{edit !== undefined && (listed || reference !== undefined) && (
				<Button
					className={styles["flush"]}
					density="compact"
					hierarchy="tertiary"
					pending={action.pending}
					onClick={() => void remove()}
				>
					{t("removeRepo")}
				</Button>
			)}
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</div>
	);
}

const VERBS = {
	"depends-on": ["dependsOn", "neededBy"],
	"deploys-to": ["deploysTo", "deployedFrom"],
	configures: ["configures", "configuredBy"],
	"shared-lib": ["sharesLibrary", "sharesLibrary"],
	imports: ["imports", "importedBy"],
	consumes: ["consumes", "consumedBy"],
	related: ["relatedTo", "relatedTo"],
} as const;

function LinkLine({
	link,
	onRemove,
}: {
	readonly link: Link;
	readonly onRemove: (() => void) | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);
	const [out, back] = VERBS[link.connection.kind];
	const other = repoWords(link.other).name;

	return (
		<div className={styles["link"]}>
			<div className={styles["grow"]}>
				<span className={styles["quiet"]}>{t(link.outgoing ? out : back)}</span> <strong>{other}</strong>
				{link.connection.note !== "" && <p className={styles["quiet"]}>{link.connection.note}</p>}
			</div>
			{onRemove !== undefined && (
				<IconButton
					aria-label={t("removeConnection", other)}
					className={styles["removeLink"]}
					hierarchy="tertiary"
					onClick={onRemove}
				>
					<CloseIcon />
				</IconButton>
			)}
		</div>
	);
}
