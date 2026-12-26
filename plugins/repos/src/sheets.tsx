// The page's dialogs: add a repo to read, and save or load repos.json.
import { Button, ControlAndLabel, Input, Stack } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type JSX, type ReactNode, useState } from "react";
import { messages } from "../messages.ts";
import type { ReadsHeld } from "./reads-screen.tsx";
import styles from "./repos.module.css";

export function AddSheet({
	held,
	get,
	readers,
	onClose,
}: {
	readonly held: ReadsHeld;
	readonly get: NonNullable<ReadsHeld["can"]["get"]>;
	readonly readers: readonly string[];
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [by, setBy] = useState(readers.length === 1 ? (readers[0] ?? "") : "");
	const [repo, setRepo] = useState("");
	const [version, setVersion] = useState("");
	const [reason, setReason] = useState("");
	const at = version.trim();

	const add = async (): Promise<void> => {
		const result = await action.run(async (ctx) =>
			get.add({ by: by.trim(), repo: repo.trim(), reason: reason.trim(), ...(at !== "" && { version: at }) }, ctx),
		);

		if (result.kind === "done") {
			onClose();
		}
	};

	return (
		<Form
			error={action.error}
			label={t("add")}
			pending={action.pending}
			ready={[by, repo, reason].every((text) => text.trim() !== "")}
			title={t("addTitle")}
			onClose={onClose}
			onSubmit={add}
		>
			<ControlAndLabel label={t("reader")}>
				<Input autoFocus={by === ""} placeholder={t("targetPlaceholder")} value={by} onValueChange={setBy} />
			</ControlAndLabel>
			<ControlAndLabel label={t("target")}>
				<Input autoFocus={by !== ""} placeholder={t("targetPlaceholder")} value={repo} onValueChange={setRepo} />
			</ControlAndLabel>
			<ControlAndLabel label={t("version")}>
				<Input placeholder={t("versionPlaceholder")} value={version} onValueChange={setVersion} />
			</ControlAndLabel>
			<ControlAndLabel label={t("reason")}>
				<Input value={reason} onValueChange={setReason} />
			</ControlAndLabel>
		</Form>
	);
}

export function FileSheet({
	held,
	files,
	which,
	onClose,
}: {
	readonly held: ReadsHeld;
	readonly files: NonNullable<ReadsHeld["can"]["files"]>;
	readonly which: "save" | "load";
	readonly onClose: () => void;
}): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const [folder, setFolder] = useState("");
	const [saved, setSaved] = useState<string | undefined>(undefined);

	const run = async (): Promise<void> => {
		const at = { folder: folder.trim() };

		if (which === "save") {
			const result = await action.run(async (ctx) => files.save(at, ctx));
			setSaved(result.kind === "done" ? result.value : undefined);

			return;
		}

		if ((await action.run(async (ctx) => files.load(at, ctx))).kind === "done") {
			onClose();
		}
	};

	return (
		<Form
			error={action.error}
			label={t(which)}
			pending={action.pending}
			ready={folder.trim() !== ""}
			title={t(which)}
			onClose={onClose}
			onSubmit={run}
		>
			<p className={styles["quiet"]}>{t(which === "save" ? "saveLead" : "loadLead")}</p>
			<ControlAndLabel label={t("folder")}>
				<Input autoFocus placeholder={t("folderPlaceholder")} value={folder} onValueChange={setFolder} />
			</ControlAndLabel>
			{saved !== undefined && <output>{t("saved", saved)}</output>}
		</Form>
	);
}

function Form({
	title,
	label,
	ready,
	pending,
	error,
	onSubmit,
	onClose,
	children,
}: {
	readonly title: string;
	readonly label: string;
	readonly ready: boolean;
	readonly pending: boolean;
	readonly error: string | undefined;
	readonly onSubmit: () => Promise<void>;
	readonly onClose: () => void;
	readonly children: ReactNode;
}): JSX.Element {
	return (
		<SheetFrame title={title} onClose={onClose}>
			<form
				onSubmit={(event) => {
					event.preventDefault();
					void onSubmit();
				}}
			>
				<Stack align="stretch" gap="medium">
					{children}
					<Button className={styles["ownWidth"]} disabled={!ready} pending={pending} type="submit">
						{label}
					</Button>
					{error !== undefined && <ErrorLine text={error} />}
				</Stack>
			</form>
		</SheetFrame>
	);
}
