// Draws the picture of an option: a file structure, a diagram or a wireframe.
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button, FileTree } from "@earendil-works/elanor-react";
import { useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useMemo } from "react";
import type { Picture, Wireframe } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./ask.module.css";
import { cellsOf, changedOf, columnsOf, type FileNode, foldersOf, treeOf } from "./pictures.ts";

type Files = Extract<Picture, { files: unknown }>["files"];

const CHANGES = ["new", "moved", "changed", "removed"] as const;

interface Props {
	readonly picture: Picture;
	/** Whether a file structure shows only what changes. */
	readonly onlyChanges: boolean;
	readonly onOnlyChanges: (only: boolean) => void;
}

export function PictureView({ picture, ...only }: Props): ReactNode {
	if ("files" in picture) {
		return <FilesView files={picture.files} key={String(only.onlyChanges)} {...only} />;
	}

	return "diagram" in picture ? (
		<div className={styles["diagram"]} data-ask-picture="diagram">
			<Markdown text={`~~~~mermaid\n${picture.diagram}\n~~~~`} />
		</div>
	) : (
		<WireframeView wireframe={picture.wireframe} />
	);
}

interface FilesProps extends Omit<Props, "picture"> {
	readonly files: Files;
}

function FilesView({ files, onlyChanges, onOnlyChanges }: FilesProps): ReactNode {
	const { t } = useMessages(messages);

	const changes = files.some(({ change }) => change !== undefined);

	const tree = useMemo(() => {
		const whole = treeOf(files);

		return onlyChanges && changes ? changedOf(whole) : whole;
	}, [files, onlyChanges, changes]);

	const counts = CHANGES.flatMap((change) => {
		const count = files.filter((file) => file.change === change).length;

		return count === 0 ? [] : [t("countOf", count, t(change))];
	});

	return (
		<div className={styles["files"]} data-ask-picture="files">
			{!changes ? null : (
				<div className={styles["filesHead"]}>
					<span className={styles["quiet"]}>{counts.join(", ")}</span>
					<Button
						aria-pressed={onlyChanges}
						data-ask-only-changes=""
						density="compact"
						hierarchy="tertiary"
						onClick={() => {
							onOnlyChanges(!onlyChanges);
						}}
					>
						{t(onlyChanges ? "allFiles" : "onlyChanges")}
					</Button>
				</div>
			)}
			<FileTree.Root aria-label={t("files")} defaultExpanded={foldersOf(tree)} items={tree}>
				{({ node }) => <FileRow node={node} />}
			</FileTree.Root>
		</div>
	);
}

function FileRow({ node: { name, change, note, children } }: { readonly node: FileNode }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<FileTree.Item className={styles["file"]} data-change={change} data-folder={children !== undefined}>
			<FileTree.ItemIcon />
			<FileTree.ItemLabel>{name}</FileTree.ItemLabel>
			{note === undefined ? null : <span className={styles["fileNote"]}>{note}</span>}
			{change === undefined ? null : (
				<span className={styles["fileChange"]} data-change={change}>
					{t(change)}
				</span>
			)}
		</FileTree.Item>
	);
}

function WireframeView({ wireframe }: { readonly wireframe: Wireframe }): ReactNode {
	const { t } = useMessages(messages);

	return (
		<section
			aria-label={t("wireframe")}
			className={styles["wireframe"]}
			data-ask-picture="wireframe"
			data-phone={wireframe.phone === true}
			style={{ gridTemplateColumns: `repeat(${String(columnsOf(wireframe))}, minmax(0, 1fr))` }}
		>
			{cellsOf(wireframe).map(({ name, row, rowEnd, column, columnEnd }) => {
				const [title = "", ...lines] = (wireframe.parts[name] ?? "").split("\n").map((line) => line.trim());

				return (
					<div
						className={styles["part"]}
						key={name}
						style={{
							gridRow: `${String(row)} / ${String(rowEnd)}`,
							gridColumn: `${String(column)} / ${String(columnEnd)}`,
						}}
					>
						<PartLine isTitle={lines.length > 0} line={title} />
						{lines.map((line, index) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a wireframe never changes, and its lines may repeat
							<PartLine key={index} line={line} />
						))}
					</div>
				);
			})}
		</section>
	);
}

function PartLine({ line, isTitle }: { readonly line: string; readonly isTitle?: boolean }): ReactNode {
	const button = /^\[(.+)\]$/.exec(line)?.[1];

	if (button !== undefined) {
		return <span className={styles["partButton"]}>{button}</span>;
	}

	return line === "" ? null : <span className={styles[isTitle === true ? "partTitle" : "partLine"]}>{line}</span>;
}
