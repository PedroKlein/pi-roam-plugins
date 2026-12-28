import { Markdown } from "@earendil-works/elanor-markdown/react";
import { Button, Stack } from "@earendil-works/elanor-react";
import type { IdOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	EditIcon,
	ErrorLine,
	type Held,
	TextEditor,
	useAction,
	useCollabText,
	useErrorText,
	useMessages,
	useThing,
} from "@earendil-works/pi-roam/v1/web";
import { type JSX, useState } from "react";
import { MemoryKind, MemoryText } from "../contract.ts";
import { messages } from "../messages.ts";
import styles from "./places.module.css";
import { Section } from "./section.tsx";

const READ = ["text"] as const;

type MemoryHeld = Held<(typeof MemoryKind)["contract"], typeof READ>;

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
	const [editing, setEditing] = useState(false);

	if (held === undefined) {
		return null;
	}

	const { text } = held.data;

	return (
		<Section
			title={t("memory")}
			actions={
				held.can.edit !== undefined &&
				!editing && (
					<Button
						hierarchy="tertiary"
						iconStart={<EditIcon />}
						onClick={() => {
							setEditing(true);
						}}
					>
						{t("edit")}
					</Button>
				)
			}
		>
			{editing ? (
				<MemoryEditor
					held={held}
					onDone={() => {
						setEditing(false);
					}}
				/>
			) : (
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
			)}
		</Section>
	);
}

/** The memory's text, which everyone editing it types into at once. */
function MemoryEditor({
	held,
	onDone,
}: {
	readonly held: MemoryHeld;
	readonly onDone: () => void;
}): JSX.Element | null {
	const { t } = useMessages(messages);
	const errorText = useErrorText();
	const action = useAction(held);
	const text = useCollabText(MemoryText, held.can.read, held.can.edit);

	switch (text.kind) {
		case "none":
		case "loading":
			return null;
		case "failed":
			return <ErrorLine text={errorText(text.error)} />;
		case "open":
			return (
				<Stack align="stretch" gap="small">
					<TextEditor className={styles["editor"]} label={t("memoryField")} language="markdown" text={text} />
					<Stack direction="row" gap="small">
						<Button
							pending={action.pending}
							onClick={() => {
								void action
									.run(async () => text.session.flush())
									.then(({ kind }) => {
										if (kind === "done") {
											onDone();
										}
									});
							}}
						>
							{t("done")}
						</Button>
					</Stack>
					{action.error !== undefined && <ErrorLine text={action.error} />}
				</Stack>
			);
	}
}
