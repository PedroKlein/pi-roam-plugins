// The file a gateway is kept in: its path beside the page's title, and the sheet that chooses it.
import { Button } from "@earendil-works/elanor-react";
import {
	ActionRow,
	DescriptionIcon,
	ErrorLine,
	InputRow,
	RowList,
	RowNote,
	RowSheet,
	useAction,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import styles from "./page.module.css";
import type { KeepInFile } from "./page.tsx";

interface SettingsFileProps {
	readonly path: string;
	readonly keep: KeepInFile | undefined;
}

export function SettingsFile({ path, keep }: SettingsFileProps): ReactNode {
	const { t } = useMessages(messages);
	const [open, setOpen] = useState(false);

	if (keep === undefined) {
		return path === "" ? null : <span className={styles["file"]}>{path}</span>;
	}

	return (
		<>
			<Button
				aria-label={path === "" ? undefined : `${t("settingsFile")}: ${path}`}
				className={styles["file"]}
				data-gateway-file=""
				density="compact"
				hierarchy="tertiary"
				onClick={() => {
					setOpen(true);
				}}
				semantic="neutral"
			>
				{path === "" ? t("settingsFile") : path}
			</Button>
			{open ? (
				<FileSheet
					keep={keep}
					onClose={() => {
						setOpen(false);
					}}
					path={path}
				/>
			) : null}
		</>
	);
}

interface FileSheetProps {
	readonly path: string;
	readonly keep: KeepInFile;
	readonly onClose: () => void;
}

function FileSheet({ path, keep, onClose }: FileSheetProps): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(keep);
	const [typed, setTyped] = useState(path);

	return (
		<RowSheet Icon={DescriptionIcon} line={null} onClose={onClose} title={t("settingsFile")}>
			{({ close }) => {
				const keepAt = (next: string) => {
					void action.run(async (ctx) => keep.keepIn({ path: next }, ctx).then(close));
				};

				const submit = () => {
					if (typed.trim() !== "") {
						keepAt(typed);
					}
				};

				return (
					<>
						<RowList>
							<RowNote>{t("fileHint")}</RowNote>
							<InputRow
								data={{ "data-gateway-file-path": "" }}
								label={t("filePath")}
								onChange={setTyped}
								onSubmit={submit}
								placeholder={t("filePlaceholder")}
								value={typed}
							/>
							<RowNote>{`${t("fileExists")} ${t("fileNever")}`}</RowNote>
							<ActionRow
								disabled={action.pending || typed.trim() === ""}
								label={t("keepInFile")}
								onChoose={submit}
								plain
							/>
							{path === "" ? null : (
								<ActionRow
									disabled={action.pending}
									label={t("stopFile")}
									onChoose={() => {
										keepAt("");
									}}
									plain
								/>
							)}
						</RowList>
						<ErrorLine text={action.error} />
					</>
				);
			}}
		</RowSheet>
	);
}
