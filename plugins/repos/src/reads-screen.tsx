// The page: each repo that reads others, opening to what it reads, why, and the notes on it.
import { Button, Heading, IconButton } from "@earendil-works/elanor-react";
import {
	AddIcon,
	ChevronRightIcon,
	CloseIcon,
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
import type { Checked, Note, Read, ReadsKind } from "../contract.ts";
import { messages } from "../messages.ts";
import { sameRepo, shortName } from "./identity.ts";
import styles from "./repos.module.css";
import { AddSheet, FileSheet } from "./sheets.tsx";

export const READS_READ = ["name", "reads", "notes"] as const;

export type ReadsHeld = ThingViewProps<typeof ReadsKind, typeof READS_READ>["held"];

export function ReadsScreen({ workspace, held }: ThingViewProps<typeof ReadsKind, typeof READS_READ>): JSX.Element {
	const { t } = useMessages(messages);
	const place = useWorkspace(workspace, ["info"]);
	const sheet = useSheet();
	const { name, reads } = held.data;
	const checked = useChecked(held);
	const byReader = [...Map.groupBy(reads, ({ by }) => by)].toSorted(([a], [b]) => a.localeCompare(b));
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
				{byReader.length === 0 ? (
					<div className={styles["empty"]}>
						<p>{t("nothing")}</p>
						<p className={styles["quiet"]}>{t("nothingLead")}</p>
					</div>
				) : (
					<ul className={styles["list"]}>
						{byReader.map(([by, own], index) => (
							<Reader key={by} by={by} checked={checked} held={held} reads={own} startsOpen={index === 0} />
						))}
					</ul>
				)}
			</section>
			{sheet.isOpen("add") && get !== undefined && (
				<AddSheet
					get={get}
					held={held}
					readers={byReader.map(([by]) => by)}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</div>
	);
}

/** What is on this machine and still fits, asked again whenever what is read changes. */
function useChecked(held: ReadsHeld): readonly Checked[] {
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { overlap } = useAction(held);
	const [checked, setChecked] = useState<readonly Checked[]>([]);
	const read = held.can.read;
	const { reads } = held.data;

	useEffect(() => {
		let live = true;

		if (read !== undefined && reads.length > 0) {
			void overlap(async (ctx) => read.check({}, ctx)).then((result) => {
				if (live && result.kind === "done") {
					setChecked(result.value);
				}
			});
		}

		return () => {
			live = false;
		};
	}, [overlap, read, reads]);

	return checked;
}

function Reader({
	held,
	by,
	reads,
	checked,
	startsOpen,
}: {
	readonly held: ReadsHeld;
	readonly by: string;
	readonly reads: readonly Read[];
	readonly checked: readonly Checked[];
	readonly startsOpen: boolean;
}): JSX.Element {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(startsOpen);
	const own = checked.filter((c) => sameRepo(c.by, by));
	const behind = own.find(({ uses }) => uses !== undefined);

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
					<span className={styles["quiet"]}>
						{t("readsNames", reads.map(({ repo }) => lastName(repo)).join(", "))}
					</span>
				</span>
				{behind !== undefined && (
					<WarningIcon aria-label={t("olderThanUsed", shortName(behind.repo))} className={styles["warning"]} />
				)}
				<ChevronRightIcon className={styles["chevron"]} />
			</button>
			{open &&
				reads.map((read) => (
					<ReadRow
						key={read.repo}
						checked={own.find((c) => sameRepo(c.repo, read.repo))}
						held={held}
						read={read}
					/>
				))}
		</li>
	);
}

function ReadRow({
	held,
	read,
	checked,
}: {
	readonly held: ReadsHeld;
	readonly read: Read;
	readonly checked: Checked | undefined;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const { edit, get } = held.can;
	const { by, repo, version, reason } = read;
	const notes = held.data.notes.filter((note) => sameRepo(note.repo, repo));
	const uses = checked?.uses;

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
				{checked?.path === "" && (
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
								: () => void action.run(async (ctx) => edit.forget({ note: note.id }, ctx))
						}
					/>
				))}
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

function lastName(identity: string): string {
	return identity.split("/").at(-1) ?? identity;
}
