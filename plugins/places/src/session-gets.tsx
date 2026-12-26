import { Markdown } from "@earendil-works/elanor-markdown/react";
import { ButtonLink, Stack } from "@earendil-works/elanor-react";
import type { Static, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ChevronRightIcon,
	ErrorLine,
	SheetFrame,
	useLinks,
	useMessages,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { firstOffered, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useNearestDefaults } from "@earendil-works/pi-roam/v1/web/sessions";
import { type JSX, type ReactNode, useEffect, useState } from "react";
import type { ConfigLayer } from "../contract.ts";
import { messages } from "../messages.ts";
import { repoWords } from "./connections.ts";
import { useOverlap } from "./overlap.ts";
import type { ConfigHeld, IndexHeld } from "./place-screen.tsx";
import styles from "./places.module.css";
import { Section } from "./section.tsx";

type Layer = Static<typeof ConfigLayer>;

const INFO = ["info"] as const;

/** What a session here starts with, one row each, opening to the places it comes from, the top one first. */
export function SessionGets({
	workspace,
	index,
	config,
}: {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	readonly config: ConfigHeld | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const { layers, error } = useLayers(workspace, index, config);
	const folder = config?.data.folder;

	const skills = layers?.flatMap((layer) => layer.skills).length ?? 0;
	const own = layers?.find((layer) => layer.here)?.skills.length ?? 0;
	const instructed = layers?.filter((layer) => layer.instructions.trim() !== "") ?? [];

	// A workstream's own references are already in its repos.
	const referring =
		layers?.filter((l) => l.kind === "profile" && l.references.length + l.links.length + l.connections.length > 0) ??
		[];

	const row = (id: string, label: string, value: string): JSX.Element => (
		<li>
			<button
				className={styles["row"]}
				type="button"
				onClick={() => {
					sheet.open(id);
				}}
			>
				<span className={styles["label"]}>{label}</span>
				<span className={styles["grow"]}>{value}</span>
				<ChevronRightIcon className={styles["chevron"]} />
			</button>
		</li>
	);

	return (
		<Section title={t("whatSessionsGet")}>
			<ul className={styles["list"]}>
				{layers !== undefined &&
					row(
						"instructions",
						t("instructions"),
						instructed.length === 0 ? t("none") : instructed.map((layer) => layer.name).join(t("inOrder")),
					)}
				{layers !== undefined &&
					row("skills", t("skills"), own > 0 && own < skills ? t("skillsFromHere", skills, own) : String(skills))}
				{referring.length > 0 &&
					row(
						"references",
						t("references"),
						String(referring.flatMap((layer) => [...layer.references, ...layer.links]).length),
					)}
				<ModelRow workspace={workspace} row={row} sheet={sheet} />
			</ul>
			{folder !== undefined && (
				<p className={styles["foot"]}>
					{t("from")} <code>{folder}</code>
				</p>
			)}
			{error !== undefined && <ErrorLine text={error} />}

			{sheet.isOpen("instructions") && (
				<LayersSheet
					title={t("instructions")}
					lead={t("instructionsLead")}
					layers={instructed}
					onClose={() => {
						sheet.close();
					}}
				>
					{(layer) => (
						<div className={styles["markdown"]}>
							<Markdown text={layer.instructions} />
						</div>
					)}
				</LayersSheet>
			)}
			{sheet.isOpen("skills") && (
				<LayersSheet
					title={t("skills")}
					lead={t("skillsLead")}
					layers={layers?.filter((layer) => layer.skills.length > 0) ?? []}
					onClose={() => {
						sheet.close();
					}}
				>
					{(layer) => (
						<ul className={styles["list"]}>
							{layer.skills.map((skill) => (
								<Item key={skill.path} title={skill.name} note={skill.description} />
							))}
						</ul>
					)}
				</LayersSheet>
			)}
			{sheet.isOpen("references") && (
				<LayersSheet
					title={t("references")}
					lead={t("referencesLead")}
					layers={referring}
					onClose={() => {
						sheet.close();
					}}
				>
					{(layer) => (
						<ul className={styles["list"]}>
							{layer.references.map((r) => (
								<Item key={r.repo} title={repoWords(r.repo).name} note={r.reason} />
							))}
							{layer.links.map((l) => (
								<Item
									key={l.url}
									title={
										<a className={styles["open"]} href={l.url} rel="noreferrer" target="_blank">
											{l.name}
										</a>
									}
									note={[...(l.repo === undefined ? [] : [repoWords(l.repo).name]), l.reason]
										.filter((words) => words !== "")
										.join(": ")}
								/>
							))}
							{layer.connections.map((c) => (
								<Item
									key={`${c.from} ${c.kind} ${c.to}`}
									title={`${repoWords(c.from).name} → ${repoWords(c.to).name}`}
									note={c.note}
								/>
							))}
						</ul>
					)}
				</LayersSheet>
			)}
		</Section>
	);
}

/** The layers, read again when the config folder changes or is applied. */
function useLayers(
	workspace: WorkspaceId,
	index: IndexHeld,
	config: ConfigHeld | undefined,
): { readonly layers: readonly Layer[] | undefined; readonly error: string | undefined } {
	const { overlap, error } = useOverlap(index);

	const [loaded, setLoaded] = useState<{ readonly key: string; readonly layers: readonly Layer[] } | undefined>(
		undefined,
	);

	const read = index.can.read;
	const key = config === undefined ? "" : `${config.data.folder}|${String(config.data.report.at)}`;

	useEffect(() => {
		let live = true;

		if (read !== undefined) {
			void overlap(async (ctx) => read.layers({ workspace }, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setLoaded({ key, layers: result.value });
				}
			});
		}

		return () => {
			live = false;
		};
	}, [workspace, read, overlap, key]);

	return { layers: loaded?.layers, error };
}

function ModelRow({
	workspace,
	row,
	sheet,
}: {
	readonly workspace: WorkspaceId;
	readonly row: (id: string, label: string, value: string) => JSX.Element;
	readonly sheet: ReturnType<typeof useSheet>;
}): JSX.Element | null {
	const { t } = useMessages(messages);
	const links = useLinks();
	const nearest = useNearestDefaults(workspace);
	const offered = useSessionModels(workspace, "new");
	const home = nearest.kind === "ready" ? nearest.home : undefined;
	const set = nearest.kind === "ready" ? (nearest.defaults?.model ?? undefined) : undefined;
	const place = useWorkspace(set === undefined || home === workspace ? undefined : home, INFO);

	if (nearest.kind !== "ready") {
		return null;
	}

	const chosen = set ?? firstOffered(offered.kind === "ready" ? offered.rows : undefined);

	const from = place.kind === "ready" ? place.held.data.info.name : "";

	const known =
		offered.kind === "ready"
			? offered.rows
					.find((provider) => provider.provider === chosen?.provider)
					?.models.find((model) => model.model === chosen?.model)?.name
			: undefined;

	const name = chosen === null ? t("noModel") : (known ?? chosen.model);
	const thinking = chosen === null || chosen.thinking === "off" ? "" : t("thinking", chosen.thinking);

	return (
		<>
			{row("model", t("model"), from === "" ? `${name}${thinking}` : t("modelFrom", name, from))}
			{sheet.isOpen("model") && (
				<SheetFrame
					title={t("model")}
					onClose={() => {
						sheet.close();
					}}
				>
					<Stack align="start" gap="medium">
						<p className={styles["lead"]}>{t("modelLead")}</p>
						<p className={styles["lead"]}>
							<strong>{`${name}${thinking}`}</strong>
							{from !== "" && <span className={styles["hitDetail"]}>{t("setIn", from)}</span>}
						</p>
						{nearest.thing !== undefined && home !== undefined && (
							<ButtonLink
								hierarchy="secondary"
								href={links.href({ kind: "thing", workspace: home, thing: nearest.thing })}
							>
								{t("openDefaults")}
							</ButtonLink>
						)}
					</Stack>
				</SheetFrame>
			)}
		</>
	);
}

function LayersSheet({
	title,
	lead,
	layers,
	onClose,
	children,
}: {
	readonly title: string;
	readonly lead: string;
	readonly layers: readonly Layer[];
	readonly onClose: () => void;
	readonly children: (layer: Layer) => ReactNode;
}): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<SheetFrame title={title} onClose={onClose}>
			<Stack align="stretch" gap="large">
				<p className={styles["lead"]}>{lead}</p>
				{layers.length === 0 && <p className={styles["empty"]}>{t("none")}</p>}
				{layers.map((layer) => (
					<section key={layer.workspace}>
						<div className={styles["layerHead"]}>
							<h3>{layer.name}</h3>
							<span className={styles["quiet"]}>{layer.here ? t("thisPlace") : t("fromAbove")}</span>
						</div>
						{children(layer)}
					</section>
				))}
			</Stack>
		</SheetFrame>
	);
}

function Item({ title, note }: { readonly title: ReactNode; readonly note: string }): JSX.Element {
	return (
		<li className={styles["item"]}>
			{title}
			{note !== "" && <span className={styles["itemNote"]}>{note}</span>}
		</li>
	);
}
