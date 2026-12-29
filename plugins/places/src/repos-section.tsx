import { Button, IconButton } from "@earendil-works/elanor-react";
import type { IdOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	AddIcon,
	ChevronRightIcon,
	CloseIcon,
	ErrorLine,
	type Held,
	type Hold,
	LanIcon,
	useAction,
	useLinks,
	useMessages,
	useSheet,
	useThing,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { ReposKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { AddRepoSheet } from "./add-repo.tsx";
import { type Link, linksOf, type Reference, repoWords, shownRepos, VERBS } from "./connections.ts";
import type { PlaceNode } from "./joins.ts";
import { LinkMap } from "./link-map.tsx";
import { LinkRow } from "./links-section.tsx";
import { layoutMap } from "./map-layout.ts";
import styles from "./places.module.css";
import { Section } from "./section.tsx";

const READ = ["repos", "references", "connections", "workstreams", "links"] as const;

/** The workstream a repo of another one belongs to. */
export type OwnerOf = (repo: string) => PlaceNode | undefined;

export type ReposHeld = Held<(typeof ReposKind)["contract"], typeof READ>;

/** The repos hold of a workstream. */
export function useRepos(
	workspace: WorkspaceId,
	thing: IdOf<typeof ReposKind> | undefined,
): Hold<(typeof ReposKind)["contract"], typeof READ> {
	return useThing(ReposKind, workspace, thing, READ);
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

/** The connected repos as a map, those of another workstream in its frame, the picked one's connections beside it. */
export function MapSection({
	held,
	ownerOf,
	onList,
}: {
	readonly held: ReposHeld;
	readonly ownerOf: OwnerOf;
	readonly onList: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const links = useLinks();
	const { repos, references, connections } = held.data;
	const all = shownRepos(repos, references, connections);
	const shown = all.filter((repo) => linksOf(repo, connections).length > 0);
	const alone = all.filter((repo) => !shown.includes(repo));
	const frameOf = (repo: string): string | undefined => (repos.includes(repo) ? undefined : ownerOf(repo)?.workspace);
	const nameOf = new Map(shown.map((repo) => [frameOf(repo), ownerOf(repo)?.name]));
	const [picked, setPicked] = useState<string | undefined>(undefined);

	const selected =
		picked !== undefined && shown.includes(picked)
			? picked
			: shown.toSorted((a, b) => linksOf(b, connections).length - linksOf(a, connections).length)[0];

	const owner = selected === undefined || repos.includes(selected) ? undefined : ownerOf(selected);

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
			{shown.length === 0 && <p className={styles["empty"]}>{t("noConnections")}</p>}
			<div className={styles["mapped"]}>
				<div>
					{shown.length > 0 && (
						<div className={styles["mapFrame"]}>
							<LinkMap
								layout={layoutMap(shown, connections, frameOf)}
								node={(repo) => ({ title: repo, body: <strong>{repoWords(repo).name}</strong> })}
								frame={(workspace) => (
									<>
										<strong>{nameOf.get(workspace)}</strong>{" "}
										<span className={styles["quiet"]}>{t("anotherWorkstream")}</span>
									</>
								)}
								selected={selected}
								onSelect={setPicked}
							/>
						</div>
					)}
					{alone.length > 0 && (
						<p className={styles["foot"]}>
							{t("unconnected", alone.map((repo) => repoWords(repo).name).join(", "))}
						</p>
					)}
				</div>
				{selected !== undefined && (
					<div aria-live="polite" className={styles["picked"]}>
						<h3>{repoWords(selected).name}</h3>
						{owner !== undefined && <p className={styles["quiet"]}>{t("repoOf", owner.name)}</p>}
						<RepoDetail key={selected} held={held} repo={selected} />
						{owner !== undefined && (
							<a
								className={styles["open"]}
								href={links.href({ kind: "workspace", workspace: owner.workspace as WorkspaceId })}
							>
								{t("open", owner.name)}
							</a>
						)}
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
	const pages = held.data.links.filter((link) => link.repo === repo);
	const reference: Reference | undefined = references.find((r) => r.repo === repo);
	const listed = repos.includes(repo);
	const removable = (listed && held.can.find !== undefined) || (reference !== undefined && edit !== undefined);

	const remove = async (): Promise<void> => {
		await action.run(async (ctx) => {
			if (listed) {
				await held.can.find?.remove({ repo }, ctx);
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
			{pages.length > 0 && (
				<ul aria-label={t("links")} className={styles["list"]}>
					{pages.map((link) => (
						<LinkRow key={link.url} underRepo held={held} link={link} />
					))}
				</ul>
			)}
			{removable && (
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
