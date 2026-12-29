import { useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { messages } from "../messages.ts";
import { type Camera, useZoom } from "./camera.ts";
import type { Tool } from "./canvas.tsx";
import { CommentIcon, MoveIcon, NoteIcon, PlayIcon } from "./icons.tsx";
import styles from "./large.module.css";

const STEP = 1.25;

/** What people do on the canvas, at its foot. Who only looks moves and plays. */
export function Toolbar({
	camera,
	tool,
	canJoin,
	onTool,
	onNote,
	onFit,
	onPlay,
}: {
	readonly camera: Camera;
	readonly tool: Tool;
	readonly canJoin: boolean;
	readonly onTool: (tool: Tool) => void;
	readonly onNote: () => void;
	readonly onFit: () => void;
	readonly onPlay: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const zoom = useZoom(camera);

	return (
		<div className={styles["tools"]} role="toolbar">
			{canJoin ? (
				<>
					<button
						aria-label={t("move")}
						aria-pressed={tool === "move"}
						onClick={() => {
							onTool("move");
						}}
						type="button"
					>
						<MoveIcon />
						<span>{t("move")}</span>
					</button>
					<button
						aria-label={t("comment")}
						aria-pressed={tool === "comment"}
						onClick={() => {
							onTool("comment");
						}}
						type="button"
					>
						<CommentIcon />
						<span>{t("comment")}</span>
					</button>
					<button aria-label={t("note")} onClick={onNote} type="button">
						<NoteIcon />
						<span>{t("note")}</span>
					</button>
					<i className={styles["line"]} />
				</>
			) : null}
			<button
				aria-label={t("zoomOut")}
				onClick={() => {
					camera.zoom(1 / STEP);
				}}
				type="button"
			>
				−
			</button>
			<button aria-label={t("showAll")} className={styles["percent"]} onClick={onFit} type="button">
				{t("percent", Math.round(zoom * 100))}
			</button>
			<button
				aria-label={t("zoomIn")}
				onClick={() => {
					camera.zoom(STEP);
				}}
				type="button"
			>
				+
			</button>
			<i className={styles["line"]} />
			<button aria-label={t("play")} onClick={onPlay} type="button">
				<PlayIcon />
				<span>{t("play")}</span>
			</button>
		</div>
	);
}
