// The apps of a place in its Settings.
import { Button } from "@earendil-works/elanor-react";
import { ErrorLine, RowNote, type ThingSettingsProps, useAction } from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useState } from "react";
import type { App, AppsKind } from "../contract.ts";
import { AppForm } from "./app-form.tsx";
import styles from "./apps-page.module.css";
import { useWords } from "./words.ts";

export const SETTINGS_READ = ["apps"] as const;

export function AppsSettings({ held }: ThingSettingsProps<typeof AppsKind, typeof SETTINGS_READ>): ReactNode {
	const t = useWords();
	const saving = useAction(held);
	const [chosen, setChosen] = useState<App>();
	const { edit } = held.can;
	const { apps } = held.data;

	return (
		<div className={styles["settings"]} data-terminal-settings="">
			{apps.length === 0 ? <RowNote>{t("noApps")}</RowNote> : null}
			{apps.map((app) => (
				<div key={app.id}>
					<Button
						aria-expanded={app.id === chosen?.id}
						hierarchy="tertiary"
						onClick={() => {
							setChosen(app.id === chosen?.id ? undefined : app);
						}}
					>
						{app.name}
					</Button>
					{app.id === chosen?.id ? (
						<>
							<ErrorLine text={saving.error} />
							<AppForm
								app={app}
								isPending={saving.pending}
								onRemove={
									edit === undefined
										? undefined
										: () => void saving.run(async (ctx) => edit.remove({ id: app.id }, ctx))
								}
								onSave={
									edit === undefined
										? undefined
										: async (next) => {
												await saving.run(async (ctx) => edit.save({ app: next }, ctx));
											}
								}
								repos={[]}
							/>
						</>
					) : null}
				</div>
			))}
		</div>
	);
}
