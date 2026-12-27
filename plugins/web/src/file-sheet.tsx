// The settings file: where it is, and what it says now.
import { Button, Input } from "@earendil-works/elanor-react";
import type { Context } from "@earendil-works/pi-roam/v1";
import { ErrorLine, SheetFrame, useAction, useMessages } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, type SubmitEvent, useId, useState } from "react";
import type { Settings } from "../contract.ts";
import { messages } from "../messages.ts";
import { fileText } from "./settings.ts";
import styles from "./web.module.css";

export function FileSheet({
	held,
	path,
	settings,
	keepIn,
	onClose,
}: {
	readonly held: Parameters<typeof useAction>[0];
	/** `""`: the settings are in Roam alone. */
	readonly path: string;
	readonly settings: Settings;
	readonly keepIn: (path: string, ctx: Context) => Promise<unknown>;
	readonly onClose: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const action = useAction(held);
	const field = useId();
	const [draft, setDraft] = useState<string>();
	const typed = draft?.trim() ?? path;

	const keep = async (next: string): Promise<void> => {
		if ((await action.run(async (ctx) => keepIn(next, ctx))).kind === "done") {
			setDraft(undefined);
		}
	};

	return (
		<SheetFrame onClose={onClose} title={t("file")}>
			<div className={styles["sheet"]} data-web-file="">
				<p>{t("fileSame")}</p>
				<form
					className={styles["where"]}
					onSubmit={(event: SubmitEvent) => {
						event.preventDefault();
						void keep(typed);
					}}
				>
					<label className={styles["quiet"]} htmlFor={field}>
						{t("fileWhere")}
					</label>
					<Input id={field} onValueChange={setDraft} placeholder={t("filePlaceholder")} value={draft ?? path} />
					{typed !== path && typed !== "" ? (
						<Button density="compact" pending={action.pending} type="submit">
							{t("fileUse")}
						</Button>
					) : null}
					{path === "" ? null : (
						<Button density="compact" hierarchy="tertiary" onClick={() => void keep("")}>
							{t("fileStop")}
						</Button>
					)}
					<ErrorLine text={action.error} />
				</form>
				<pre className={styles["code"]}>{fileText(settings).trimEnd()}</pre>
				<p className={styles["quiet"]}>{t("fileNote")}</p>
			</div>
		</SheetFrame>
	);
}
