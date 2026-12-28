// The sheet that makes a template of a routine: what it is good for, what its blanks start with, and all of its text.
import { Button, CopyButton, Input, TextArea } from "@earendil-works/elanor-react";
import {
	DownloadIcon,
	ErrorLine,
	RowList,
	SheetFrame,
	SwitchRow,
	useAction,
	useHeld,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import { type Draft, Making } from "../contract.ts";
import { FillFields } from "./blanks-field.tsx";
import { Labelled } from "./labelled.tsx";
import styles from "./routines.module.css";
import { fileOf, templateOf } from "./templates.ts";
import { useWords } from "./words.ts";

const NO_READ = [] as const;

export function TemplateSheet({ draft, onClose }: { readonly draft: Draft; readonly onClose: () => void }): ReactNode {
	const t = useWords();
	const [{ template, tied }, setMade] = useState(() => templateOf(draft));
	const [lent, setLent] = useState(false);
	const making = useHeld(Making, {}, NO_READ);
	const action = useAction();
	const file = fileOf(template);

	const change = (next: Partial<typeof template>): void => {
		setMade({ template: { ...template, ...next }, tied });
	};

	const keep = async (): Promise<void> => {
		if (making.kind !== "ready") {
			return;
		}

		const kept = await action.run(async (context) => making.held.plain.keep({ template, lent }, context));

		if (kept.kind === "done") {
			onClose();
		}
	};

	const download = (): void => {
		const link = document.createElement("a");
		link.href = URL.createObjectURL(new Blob([file], { type: "application/json" }));
		link.download = `${template.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.routine.json`;
		link.click();
		URL.revokeObjectURL(link.href);
	};

	return (
		<SheetFrame onClose={onClose} title={t("saveTemplate")}>
			<div className={styles["form"]} data-routine-template-sheet="">
				<Labelled label={t("name")}>
					{(id) => (
						<Input
							id={id}
							maxLength={100}
							onValueChange={(name) => {
								change({ name });
							}}
							value={template.name}
						/>
					)}
				</Labelled>
				<Labelled label={t("templateAbout")}>
					{(id) => (
						<Input
							id={id}
							maxLength={300}
							onValueChange={(about) => {
								change({ about });
							}}
							value={template.about}
						/>
					)}
				</Labelled>
				{template.blanks.length === 0 ? null : (
					<>
						<p className={styles["quiet"]}>{t("templateDefaults")}</p>
						<FillFields
							blanks={template.blanks}
							onChange={(blanks) => {
								change({ blanks });
							}}
						/>
					</>
				)}
				{tied ? <p className={styles["quiet"]}>{t("leftOut")}</p> : null}
				<Labelled hint={t("templateRead")} label={t("templateText")}>
					{(id) => <TextArea id={id} monospace readOnly rows={12} value={file} />}
				</Labelled>
				<RowList>
					<SwitchRow
						checked={lent}
						description={t("agentsMayUseHint")}
						label={t("agentsMayUse")}
						onChange={setLent}
					/>
				</RowList>
				<ErrorLine text={action.error} />
				<div className={styles["actions"]}>
					<Button
						data-routine-keep=""
						disabled={making.kind !== "ready" || template.name.trim() === ""}
						onClick={() => void keep()}
						pending={action.pending}
					>
						{t("keepTemplate")}
					</Button>
					<Button hierarchy="secondary" iconStart={<DownloadIcon />} onClick={download}>
						{t("download")}
					</Button>
					<CopyButton value={file}>{t("copy")}</CopyButton>
				</div>
			</div>
		</SheetFrame>
	);
}
