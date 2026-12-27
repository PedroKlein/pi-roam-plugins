// The page's dialogs: add a repo to read, move a repo's list into the repo and back, and save or load repos.json.
import { Button, ControlAndLabel, Input, Stack } from "@earendil-works/elanor-react";
import { ErrorLine, SheetFrame, useAction, useMessages, WarningIcon } from "@earendil-works/pi-roam/v1/web";
import { type JSX, type ReactNode, useEffect, useState } from "react";
import type { Move } from "../contract.ts";
import { messages } from "../messages.ts";
import { lastName, shortName } from "./identity.ts";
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

interface KeepProps {
	readonly held: ReadsHeld;
	readonly files: NonNullable<ReadsHeld["can"]["files"]>;
	readonly by: string;
	readonly onClose: () => void;
}

/** Shows the file before the list moves into it. */
export function KeepSheet({ held, files, by, onClose }: KeepProps): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);
	// eslint-disable-next-line @typescript-eslint/unbound-method -- a plain function per visit; only its type is a method
	const { run } = action;
	const [move, setMove] = useState<Move | undefined>(undefined);
	const reader = lastName(by);
	const stays = move?.stays ?? [];

	useEffect(() => {
		void run(async (ctx) => files.preview({ by }, ctx)).then((result) => {
			if (result.kind === "done") {
				setMove(result.value);
			}
		});
	}, [run, files, by]);

	const keep = async (): Promise<void> => {
		if ((await run(async (ctx) => files.keep({ by }, ctx))).kind === "done") {
			onClose();
		}
	};

	return (
		<Form
			error={action.error}
			label={t("moveToRepo")}
			pending={action.pending}
			ready={move !== undefined}
			title={t("keepTitle", reader)}
			onClose={onClose}
			onSubmit={keep}
		>
			<div className={styles["keep"]}>
				<p>
					{t("keepLead")} <strong>.roam/repos.json</strong>. {t("keepLeadAfter")}
				</p>
				{move !== undefined && move.visibility !== "private" && (
					<p className={styles["advice"]}>
						<WarningIcon className={styles["warning"]} />
						<span className={styles["grow"]}>
							{t(move.visibility === "public" ? "publicRepo" : "unknownRepo", reader)}
						</span>
					</p>
				)}
				{stays.length > 0 && (
					<p>
						<strong>{stays.map(shortName).join(", ")}</strong> {t(stays.length === 1 ? "staysOne" : "staysMany")}
					</p>
				)}
				{move !== undefined && (
					<div>
						<p className={styles["quiet"]}>{t("fileHolds")}</p>
						{/* biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls, so the keyboard has to reach it */}
						<pre className={styles["file"]} tabIndex={0}>
							{move.text}
						</pre>
					</div>
				)}
			</div>
		</Form>
	);
}

export function UnkeepSheet({ held, files, by, onClose }: KeepProps): JSX.Element {
	const { t } = useMessages(messages);
	const action = useAction(held);

	const unkeep = async (): Promise<void> => {
		if ((await action.run(async (ctx) => files.unkeep({ by }, ctx))).kind === "done") {
			onClose();
		}
	};

	return (
		<Form
			ready
			error={action.error}
			label={t("moveToRoam")}
			pending={action.pending}
			title={t("unkeepTitle")}
			onClose={onClose}
			onSubmit={unkeep}
		>
			<div className={styles["keep"]}>
				<p>
					{t("unkeepLead")} <strong>.roam/repos.json</strong>. {t("unkeepLeadAfter")}
				</p>
			</div>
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
