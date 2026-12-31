// Below a part: what it was recorded or read from, and whether those lines changed since.
import { Button } from "@earendil-works/elanor-react";
import { useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { useEscape } from "../artifacts/escape.ts";
import type { Room } from "../artifacts/web.tsx";
import type { Changed, Piece, Recording, Source } from "../contract.ts";
import { messages } from "../messages.ts";
import { ChangedIcon, CloseIcon, RecordedIcon } from "./icons.tsx";
import type { HeldExplainer } from "./piece-frame.tsx";
import styles from "./sources.module.css";

const day = (at: number): string => new Date(at).toLocaleDateString(undefined, { day: "numeric", month: "long" });

const nameOf = (source: Source): string =>
	source.kind === "file" ? (source.file.split(/[/\\]/u).at(-1) ?? source.file) : source.title;

export function Sources({
	held,
	piece,
	changed,
	room,
}: {
	readonly held: HeldExplainer;
	readonly piece: Piece;
	readonly changed: readonly Changed[];
	readonly room: Room;
}): ReactNode {
	const { t } = useMessages(messages);
	const [isOpen, setOpen] = useState(false);
	const { sources } = piece;
	const recorded = held.data.recordings.filter(({ id }) => piece.recordings.includes(id));
	const [newest] = recorded.toSorted((a, b) => b.at - a.at);
	const [first] = sources;

	if (first === undefined && newest === undefined) {
		return <p className={styles["line"]}>{t("unsourced")}</p>;
	}

	const read = first && (sources.length === 1 ? t("readIn", nameOf(first)) : t("filesRead", sources.length));

	return (
		<div className={styles["line"]} data-sources={piece.id}>
			<button
				aria-expanded={isOpen}
				onClick={() => {
					setOpen(!isOpen);
				}}
				type="button"
			>
				{newest === undefined ? null : (
					<span>
						<RecordedIcon />
						{t("recordedOn", day(newest.at))}
					</span>
				)}
				{read === undefined ? null : <span>{read}</span>}
				{changed.length === 0 ? null : (
					<span className={styles["changed"]}>
						<ChangedIcon />
						{t("changedSince", changed[0]?.file.split(/[/\\]/u).at(-1) ?? "")}
					</span>
				)}
			</button>
			{isOpen ? (
				<Whole
					changed={changed}
					held={held}
					onClose={() => {
						setOpen(false);
					}}
					piece={piece}
					recorded={recorded}
					room={room}
				/>
			) : null}
		</div>
	);
}

function Whole({
	held,
	piece,
	recorded,
	changed,
	room,
	onClose,
}: {
	readonly held: HeldExplainer;
	readonly piece: Piece;
	readonly recorded: readonly Recording[];
	readonly changed: readonly Changed[];
	readonly room: Room;
	readonly onClose: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	useEscape(onClose);

	return (
		<fieldset className={styles["whole"]}>
			<header>
				<strong>{t("comesFrom")}</strong>
				<button aria-label={t("close")} onClick={onClose} type="button">
					<CloseIcon />
				</button>
			</header>
			{recorded.length === 0 ? null : (
				<section>
					<strong>{t("recorded")}</strong>
					{recorded.map((recording) => (
						<Recorded
							changed={changed.filter(({ from }) => from === recording.id)}
							held={held}
							key={recording.id}
							recording={recording}
						/>
					))}
				</section>
			)}
			{piece.sources.length === 0 ? null : (
				<section>
					<strong>{t("read")}</strong>
					<ul>
						{piece.sources.map((source) => (
							<li key={JSON.stringify(source)}>
								<Read
									change={changed.find(
										({ file, from }) =>
											source.kind === "file" && file === source.file && from === source.from,
									)}
									source={source}
								/>
							</li>
						))}
					</ul>
				</section>
			)}
			{changed.length === 0 ? null : <CheckAgain changed={changed} onDone={onClose} piece={piece} room={room} />}
		</fieldset>
	);
}

function Recorded({
	held,
	recording,
	changed,
}: {
	readonly held: HeldExplainer;
	readonly recording: Recording;
	readonly changed: readonly Changed[];
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [text, setText] = useState<string>();
	const { read } = held.can;
	const at = new Date(recording.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

	return (
		<div>
			<code>{recording.how}</code>
			<small>{`${day(recording.at)}, ${at}`}</small>
			{changed.map(({ file }) => (
				<span className={styles["changed"]} key={file}>
					<ChangedIcon />
					{t("changedSince", file)}
				</span>
			))}
			{read === undefined ? null : (
				<button
					className={styles["link"]}
					onClick={() => {
						if (text !== undefined) {
							setText(undefined);

							return;
						}

						void action
							.run(async (context) => read.recording({ recording: recording.id }, context))
							.then((found) => {
								if (found.kind === "done") {
									setText(found.value.text);
								}
							});
					}}
					type="button"
				>
					{t(text === undefined ? "showRecording" : "hideRecording")}
				</button>
			)}
			{text === undefined ? null : <pre>{text}</pre>}
		</div>
	);
}

function Read({ source, change }: { readonly source: Source; readonly change: Changed | undefined }): ReactNode {
	const { t } = useMessages(messages);

	if (source.kind === "page") {
		return (
			<a href={source.url} rel="noreferrer" target="_blank">
				{source.title}
			</a>
		);
	}

	return (
		<details>
			<summary>
				<code>{source.file}</code>, {t("lines", source.from, source.to)}
				{change === undefined ? null : (
					<span className={styles["changed"]}>
						<ChangedIcon />
						{t(change.isGone === true ? "fileGone" : "linesChanged")}
					</span>
				)}
			</summary>
			<pre>{source.text}</pre>
		</details>
	);
}

/** Asks Pi to look at what changed again, as a comment on the whole part. */
function CheckAgain({
	piece,
	changed,
	room: { talk, pi },
	onDone,
}: {
	readonly piece: Piece;
	readonly changed: readonly Changed[];
	readonly room: Room;
	readonly onDone: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(talk);
	const { join } = talk.can;

	return pi === undefined || join === undefined ? null : (
		<Button
			hierarchy="secondary"
			onClick={() => {
				const id = crypto.randomUUID();
				const text = t("askCheck", [...new Set(changed.map(({ file }) => file))].join(", "));
				const whole = { part: { name: "", path: "", text: "" }, spot: { x: 1, y: 0 } };

				void action
					.run(async (context) => join.comment({ id, on: piece.id, ...whole, text, asks: [] }, context))
					.then(async ({ kind }) => {
						if (kind === "done" && (await pi.send([id]))) {
							onDone();
						}
					});
			}}
			pending={action.pending || pi.isPending}
		>
			{t("checkAgain")}
		</Button>
	);
}
