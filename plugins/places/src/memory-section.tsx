import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button, Stack, TextArea } from "@earendil-works/elanor-react";
import type { IdOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { EditIcon, ErrorLine, useAction, useMessages, useThing } from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { MemoryKind } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./places.module.css";
import { Section } from "./section.tsx";

const READ = ["text"] as const;

/** The memory as agents read it, with Edit for those who may. */
export function MemorySection({
	workspace,
	thing,
}: {
	readonly workspace: WorkspaceId;
	readonly thing: IdOf<typeof MemoryKind>;
}): JSX.Element | null {
	const { t } = useMessages(messages);
	const hold = useThing(MemoryKind, workspace, thing, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const [draft, setDraft] = useState<string | undefined>(undefined);

	if (held === undefined) {
		return null;
	}

	const edit = held.can.edit;
	const { text } = held.data;

	const save = async (): Promise<void> => {
		if (edit === undefined || draft === undefined) {
			return;
		}

		const result = await action.run(async (ctx) => edit.set({ text: draft }, ctx));

		if (result.kind === "done") {
			setDraft(undefined);
		}
	};

	return (
		<Section
			title={t("memory")}
			actions={
				edit !== undefined &&
				draft === undefined && (
					<Button
						hierarchy="tertiary"
						iconStart={<EditIcon />}
						onClick={() => {
							setDraft(text);
						}}
					>
						{t("edit")}
					</Button>
				)
			}
		>
			{draft === undefined ? (
				<div className={styles["memory"]}>
					{text.trim() === "" ? (
						<p>{t("noMemory")}</p>
					) : (
						<div className={styles["markdown"]}>
							<Markdown text={text} />
						</div>
					)}
					<p className={styles["quiet"]}>{t("memoryNote")}</p>
				</div>
			) : (
				<Stack gap="small">
					<TextArea
						aria-label={t("memoryField")}
						autoFocus
						monospace
						rows={18}
						value={draft}
						onValueChange={setDraft}
					/>
					<Stack direction="row" gap="small">
						<Button pending={action.pending} onClick={() => void save()}>
							{t("save")}
						</Button>
						<Button
							hierarchy="tertiary"
							onClick={() => {
								setDraft(undefined);
							}}
						>
							{t("cancel")}
						</Button>
					</Stack>
				</Stack>
			)}
			{action.error !== undefined && <ErrorLine text={action.error} />}
		</Section>
	);
}
