// The page: each repo that reads others, opening to what it reads, why, and the notes on it.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import {
	AddIcon,
	ChevronRightIcon,
	CloseIcon,
	DescriptionIcon,
	DownloadIcon,
	ErrorLine,
	Menu,
	MoreHorizIcon,
	type ThingViewProps,
	UploadFileIcon,
	useAction,
	useMessages,
	usePopup,
	useSheet,
	useWorkspace,
	WarningIcon,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useEffect, useState } from "react";
import type { Listed, Note, Read, Reader, ReadsKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { lastName, sameRepo, shortName } from "./identity.ts";
import styles from "./repos.module.css";
import { AddSheet, FileSheet, KeepSheet, UnkeepSheet } from "./sheets.tsx";

export const READS_READ = ["name", "reads", "notes", "listFiles"] as const;

export type ReadsHeld = ThingViewProps<typeof ReadsKind, typeof READS_READ>["held"];

export function ReadsScreen({ workspace, held }: ThingViewProps<typeof ReadsKind, typeof READS_READ>): JSX.Element {
	const { t } = useMessages(messages);
	const place = useWorkspace(workspace, ["info"]);
	const sheet = useSheet();
	const { name } = held.data;
	const readers = useReaders(held);
	const get = held.can.get;

	return (
		<div className={styles["page"]}>
			<header className={styles["header"]}>
				<div className={styles["grow"]}>
					<Heading level={1} size={4}>
						{name}
					</Heading>
					{place.kind === "ready" && <p className={styles["quiet"]}>{t("inPlace", place.held.data.info.name)}</p>}
				</div>
				<FileMenu held={held} />
			</header>
			<section>
				<div className={styles["sectionHead"]}>
					<h2>{t("whatReposRead")}</h2>
					{get !== undefined && (
						<Button
							hierarchy="tertiary"
							iconStart={<AddIcon />}
							onClick={() => {
								sheet.open("add");
							}}
						>
							{t("add")}
						</Button>
					)}
				</div>
				{readers.length === 0 ? (
					<div className={styles["empty"]}>
						<p>{t("nothing")}</p>
						<p className={styles["quiet"]}>{t("nothingLead")}</p>
					</div>
				) : (
					<ul className={styles["list"]}>
						{readers.map((reader, index) => (
							<ReaderRow key={reader.by} held={held} reader={reader} startsOpen={index === 0} />
						))}
					</ul>
				)}
			</section>
			{sheet.isOpen("add") && get !== undefined && (
				<AddSheet
					get={get}
					held={held}
					readers={readers.map(({ by }) => by)}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</div>
	);
}

/** What each repo reads as it stands on this machine, asked again whenever Roam's part or a repo's file changes. */
function useReaders(held: ReadsHeld): readonly Reader[] {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { overlap } = useAction(held);
	const [checked, setChecked] = useState<readonly Reader[] | undefined>(undefined);
	const read = held.can.read;
	const { reads, notes, listFiles } = held.data;

	useEffect(() => {
		let live = true;

		if (read !== undefined && [reads, notes, listFiles].some((all) => all.length > 0)) {
			void overlap(async (ctx) => read.check({}, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setChecked(result.value);
				}
			});
		}

		return () => {
			live = false;
		};
	}, [overlap, read, reads, notes, listFiles]);

	if (reads.length === 0 && listFiles.length === 0) {
		return [];
	}

	return (checked ?? storedReaders(reads, notes))
		.filter((reader) => reader.reads.length > 0 || reader.file !== undefined)
		.toSorted((a, b) => a.by.localeCompare(b.by));
}

/** What Roam keeps, to show until the repos' folders have been looked at. */
function storedReaders(reads: readonly Read[], notes: readonly Note[]): readonly Reader[] {
	return [...Map.groupBy(reads, ({ by }) => by)].map(([by, own]) => ({
		by,
		reads: own.map((read) => ({
			read,
			notes: notes.filter((note) => sameRepo(note.repo, read.repo)),
			// Not known yet, and a missing folder is worth a line: any path hides it.
			path: "?",
			inFile: false,
			unpublished: false,
		})),
	}));
}

function ReaderRow({
	held,
	reader,
	startsOpen,
}: {
	readonly held: ReadsHeld;
	readonly reader: Reader;
	readonly startsOpen: boolean;
}): JSX.Element {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(startsOpen);
	const { by, file, reads } = reader;
	const behind = reads.find(({ uses }) => uses !== undefined);
	const names = reads.map(({ read }) => lastName(read.repo)).join(", ");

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
					<strong>{lastName(by)}</strong>{" "}
					<span className={styles["quiet"]}>{names === "" ? t("readsNothing") : t("readsNames", names)}</span>
				</span>
				{(behind !== undefined || file?.problem !== undefined) && (
					<WarningIcon
						aria-label={behind === undefined ? file?.problem : t("olderThanUsed", shortName(behind.read.repo))}
						className={styles["warning"]}
					/>
				)}
				<ChevronRightIcon className={styles["chevron"]} />
			</button>
			{open && (
				<>
					{reads.map((listed) => (
						<ReadRow key={listed.read.repo} held={held} isKept={file !== undefined} listed={listed} />
					))}
					<Keeping held={held} reader={reader} />
				</>
			)}
		</li>
	);
}

/** Where the repo's list is, and the way to move it. */
function Keeping({ held, reader }: { readonly held: ReadsHeld; readonly reader: Reader }): JSX.Element | null {
	const { t } = useMessages(messages);
	const sheet = useSheet();
	const { by, file, reads } = reader;
	const files = held.can.files;
	const isMovable = reads.some(({ inFile, unpublished }) => !inFile && !unpublished);

	if (file === undefined && files === undefined) {
		return null;
	}

	const close = (): void => {
		sheet.close();
	};

	return (
		<div className={styles["keeping"]} data-keeping={by}>
			{file !== undefined && (
				<>
					<DescriptionIcon />
					<span>{file.problem ?? t(file.committed ? "keptIn" : "keptUncommitted", ".roam/repos.json")}</span>
				</>
			)}
			{files !== undefined && file?.problem === undefined && (
				<>
					{(file === undefined || isMovable) && (
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								sheet.open(`keep:${by}`);
							}}
						>
							{t(file === undefined ? "keepInRepo" : "keepRest")}
						</Button>
					)}
					{file !== undefined && (
						<Button
							density="compact"
							hierarchy="tertiary"
							onClick={() => {
								sheet.open(`unkeep:${by}`);
							}}
						>
							{t("keepInRoam")}
						</Button>
					)}
					{sheet.isOpen(`keep:${by}`) && <KeepSheet by={by} files={files} held={held} onClose={close} />}
					{sheet.isOpen(`unkeep:${by}`) && <UnkeepSheet by={by} files={files} held={held} onClose={close} />}
				</>
			)}
		</div>
	);
}

function ReadRow({
	held,
	listed: { read, notes, path, uses, inFile, unpublished },
	isKept,
}: {
	readonly held: ReadsHeld;
	readonly listed: Listed;
	readonly isKept: boolean;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { edit, get } = held.can;
	const { by, repo, version, reason } = read;

	const getAt = (wanted: string | undefined): void => {
		void action.run(async (ctx) => {
			const { version: _version, ...rest } = read;
			await get?.add({ ...rest, ...(wanted !== undefined && { version: wanted }) }, ctx);
		});
	};

	return (
		<div className={styles["read"]} data-read={repo}>
			<div className={styles["grow"]}>
				<strong>{shortName(repo)}</strong>{" "}
				{version !== undefined && <span className={styles["quiet"]}>{version}</span>}
				<p className={styles["quiet"]}>{reason}</p>
				{uses !== undefined && (
					<p className={styles["advice"]}>
						<WarningIcon className={styles["warning"]} />
						<span>{t("usesOther", lastName(by), uses)}</span>
						{get !== undefined && (
							<Button
								density="compact"
								hierarchy="tertiary"
								pending={action.pending}
								onClick={() => {
									getAt(uses);
								}}
							>
								{t("readAt", uses)}
							</Button>
						)}
					</p>
				)}
				{path === "" && (
					<p className={styles["advice"]}>
						<span>{t("notHere")}</span>
						{get !== undefined && (
							<Button
								density="compact"
								hierarchy="tertiary"
								pending={action.pending}
								onClick={() => {
									getAt(version);
								}}
							>
								{t("getIt")}
							</Button>
						)}
					</p>
				)}
				{notes.map((note) => (
					<NoteLine
						key={note.id}
						note={note}
						readAt={version}
						onRemove={
							edit === undefined
								? undefined
								: () => void action.run(async (ctx) => edit.forget({ note: note.id, by }, ctx))
						}
					/>
				))}
				{isKept && !inFile && (
					<p className={styles["quiet"]}>{unpublished ? t("keptPrivate", lastName(by)) : t("keptHere")}</p>
				)}
				{action.error !== undefined && <ErrorLine text={action.error} />}
			</div>
			{edit !== undefined && (
				<IconButton
					aria-label={t("stopReading", shortName(repo))}
					hierarchy="tertiary"
					onClick={() => void action.run(async (ctx) => edit.remove({ by, repo }, ctx))}
				>
					<CloseIcon />
				</IconButton>
			)}
		</div>
	);
}

/** A note, with the version it was written for once that isn't the one read. */
function NoteLine({
	note: { text, on, version },
	readAt,
	onRemove,
}: {
	readonly note: Note;
	readonly readAt: string | undefined;
	readonly onRemove: (() => void) | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);
	const day = new Date(`${on}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" });

	return (
		<div className={styles["note"]}>
			<p className={styles["grow"]}>
				{text}{" "}
				<span className={styles["quiet"]}>
					{version === undefined || version === readAt ? t("noteBy", day) : t("noteByAt", day, version)}
				</span>
			</p>
			{onRemove !== undefined && (
				<IconButton
					aria-label={t("removeNote")}
					className={styles["removeNote"]}
					hierarchy="tertiary"
					onClick={onRemove}
				>
					<CloseIcon />
				</IconButton>
			)}
		</div>
	);
}

function FileMenu({ held }: { readonly held: ReadsHeld }): JSX.Element | null {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const sheet = useSheet();
	const files = held.can.files;

	if (files === undefined) {
		return null;
	}

	const which = (["save", "load"] as const).find((name) => sheet.isOpen(name));

	return (
		<>
			<Menu.Root popup={popup}>
				<Menu.Trigger
					render={
						<IconButton aria-label={t("more")} hierarchy="tertiary">
							<MoreHorizIcon />
						</IconButton>
					}
				/>
				<Menu.Portal>
					<Menu.Positioner align="end" sideOffset={4}>
						<Menu.Popup>
							<Menu.Item
								icon={<UploadFileIcon />}
								onClick={() => {
									sheet.open("save");
								}}
							>
								{t("save")}
							</Menu.Item>
							<Menu.Item
								icon={<DownloadIcon />}
								onClick={() => {
									sheet.open("load");
								}}
							>
								{t("load")}
							</Menu.Item>
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{which !== undefined && (
				<FileSheet
					files={files}
					held={held}
					which={which}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</>
	);
}
