import {
	Button,
	Checkbox,
	ControlAndLabel,
	IconButton,
	Input,
	SelectionControlAndLabel,
	Stack,
} from "@earendil-works/elanor-react";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	DownloadIcon,
	ErrorLine,
	GroupIcon,
	Menu,
	MoreHorizIcon,
	RefreshIcon,
	SheetFrame,
	UploadFileIcon,
	useAction,
	useMessages,
	usePopup,
	useSheet,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { messages } from "../messages.ts";
import { StartRulesSheet } from "./participant-start.tsx";
import type { ConfigHeld, IndexHeld } from "./place-screen.tsx";
import styles from "./places.module.css";

const INFO = ["info"] as const;

type Files = NonNullable<IndexHeld["can"]["files"]>;

/** What isn't done every day: apply `place.json` again, import into the place, export it. */
export function PlaceMenu({
	workspace,
	index,
	config,
	profile,
	saysWho,
}: {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	readonly config: ConfigHeld | undefined;
	readonly profile: boolean;
	readonly saysWho: boolean;
}): JSX.Element | null {
	const { t } = useMessages(messages);
	const popup = usePopup();
	const sheet = useSheet();
	const own = useWorkspace(workspace, INFO);
	const name = own.kind === "ready" && own.held.data.info.present ? own.held.data.info.name : "";
	const applying = useAction(config);
	const apply = config?.can.edit?.apply;
	const files = index.can.files;

	if (apply === undefined && files === undefined && !saysWho) {
		return null;
	}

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
							{saysWho && (
								<Menu.Item
									icon={<GroupIcon />}
									onClick={() => {
										sheet.open("who");
									}}
								>
									{t("whoCanStart")}
								</Menu.Item>
							)}
							{apply !== undefined && (
								<Menu.Item
									icon={<RefreshIcon />}
									onClick={() => {
										sheet.open("apply");
										void applying.run(async (ctx) => apply(ctx));
									}}
								>
									{t("applyAgain")}
								</Menu.Item>
							)}
							{files !== undefined && (
								<>
									<Menu.Item
										icon={<DownloadIcon />}
										onClick={() => {
											sheet.open("import");
										}}
									>
										{t("importHere")}
									</Menu.Item>
									<Menu.Item
										icon={<UploadFileIcon />}
										onClick={() => {
											sheet.open("export");
										}}
									>
										{t("exportThis")}
									</Menu.Item>
								</>
							)}
						</Menu.Popup>
					</Menu.Positioner>
				</Menu.Portal>
			</Menu.Root>
			{sheet.isOpen("apply") && config !== undefined && (
				<SheetFrame
					title="place.json"
					onClose={() => {
						sheet.close();
					}}
				>
					{applying.pending ? <p>{t("applying")}</p> : <Report config={config} />}
					{applying.error !== undefined && <ErrorLine text={applying.error} />}
				</SheetFrame>
			)}
			{sheet.isOpen("who") && (
				<StartRulesSheet
					index={index}
					name={name}
					profile={profile}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
			{sheet.isOpen("import") && files !== undefined && (
				<ImportSheet
					files={files}
					index={index}
					workspace={workspace}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
			{sheet.isOpen("export") && files !== undefined && (
				<ExportSheet
					files={files}
					index={index}
					workspace={workspace}
					onClose={() => {
						sheet.close();
					}}
				/>
			)}
		</>
	);
}

/** What the last apply made or changed, and what it couldn't use. */
export function Report({ config }: { readonly config: ConfigHeld }): JSX.Element {
	const { t } = useMessages(messages);
	const { folder, report } = config.data;

	return (
		<Stack align="stretch" gap="medium">
			<p className={styles["lead"]}>
				{t("from")} <code>{folder}</code>
				{report.at > 0 && (
					<span className={styles["hitDetail"]}>{t("appliedAt", new Date(report.at).toLocaleString())}</span>
				)}
			</p>
			<Lines title={t("problems")} lines={report.problems} />
			<Lines title={t("applied")} lines={report.applied} />
			{report.applied.length + report.problems.length === 0 && <p>{t("nothingApplied")}</p>}
		</Stack>
	);
}

function Lines({ title, lines }: { readonly title: string; readonly lines: readonly string[] }): JSX.Element | null {
	if (lines.length === 0) {
		return null;
	}

	return (
		<section>
			<h3 className={styles["groupTitle"]}>{title}</h3>
			<ul className={styles["list"]}>
				{lines.map((line) => (
					<li key={line} className={styles["item"]}>
						{line}
					</li>
				))}
			</ul>
		</section>
	);
}

interface SheetProps {
	readonly workspace: WorkspaceId;
	readonly index: IndexHeld;
	readonly files: Files;
	readonly onClose: () => void;
}

function ImportSheet({ workspace, index, files, onClose }: SheetProps): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(index);
	const [folder, setFolder] = useState("");

	const [done, setDone] = useState<
		| { readonly made: readonly string[]; readonly updated: readonly string[]; readonly problems: readonly string[] }
		| undefined
	>(undefined);

	const run = async (): Promise<void> => {
		const result = await action.run(async (ctx) =>
			files.importFolder({ folder: folder.trim(), parent: workspace }, ctx),
		);

		setDone(result.kind === "done" ? result.value : undefined);
	};

	return (
		<SheetFrame title={t("importTitle")} onClose={onClose}>
			<Stack align="stretch" gap="medium">
				<p className={styles["lead"]}>{t("importLead")}</p>
				<FolderField value={folder} onChange={setFolder} />
				<Button
					className={styles["ownWidth"]}
					disabled={folder.trim() === ""}
					pending={action.pending}
					onClick={() => void run()}
				>
					{t("import")}
				</Button>
				{action.error !== undefined && <ErrorLine text={action.error} />}
				{done !== undefined && (
					<output className={styles["results"]}>
						<Lines title={t("problems")} lines={done.problems} />
						<Lines title={t("made")} lines={done.made} />
						<Lines title={t("updated")} lines={done.updated} />
					</output>
				)}
			</Stack>
		</SheetFrame>
	);
}

function ExportSheet({ workspace, index, files, onClose }: SheetProps): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(index);
	const [folder, setFolder] = useState("");
	const [memory, setMemory] = useState(false);
	const [written, setWritten] = useState<readonly string[]>([]);

	const run = async (): Promise<void> => {
		const result = await action.run(async (ctx) =>
			files.exportPlace({ workspace, folder: folder.trim(), memory }, ctx),
		);

		setWritten(result.kind === "done" ? result.value.folders : []);
	};

	return (
		<SheetFrame title={t("exportTitle")} onClose={onClose}>
			<Stack align="stretch" gap="medium">
				<p className={styles["lead"]}>{t("exportLead")}</p>
				<FolderField value={folder} onChange={setFolder} />
				<SelectionControlAndLabel
					control={
						<Checkbox.Root checked={memory} onCheckedChange={setMemory}>
							<Checkbox.Indicator />
						</Checkbox.Root>
					}
				>
					{t("withMemory")}
				</SelectionControlAndLabel>
				<Button
					className={styles["ownWidth"]}
					disabled={folder.trim() === ""}
					pending={action.pending}
					onClick={() => void run()}
				>
					{t("export")}
				</Button>
				{action.error !== undefined && <ErrorLine text={action.error} />}
				<output className={styles["results"]}>
					<Lines title={t("written")} lines={written} />
				</output>
			</Stack>
		</SheetFrame>
	);
}

function FolderField({
	value,
	onChange,
}: {
	readonly value: string;
	readonly onChange: (folder: string) => void;
}): JSX.Element {
	const { t } = useMessages(messages);

	return (
		<ControlAndLabel label={t("folder")}>
			<Input autoFocus placeholder="~/" value={value} onValueChange={onChange} />
		</ControlAndLabel>
	);
}
